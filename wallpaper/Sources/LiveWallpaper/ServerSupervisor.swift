import Foundation

/// Giữ server terrarium (`node server.js`) chạy cùng app: mở app là đủ, không cần terminal hay Claude Code.
/// Cứ 10 giây hỏi thử URL; không ai trả lời thì tự chạy server của repo đã cài app (đường dẫn ghi trong Info.plist
/// lúc build). Server do app chạy mà chết thì bật lại, giãn dần tới 60 giây. Đã có server khác (plugin, chạy tay) thì
/// để yên. Thoát app chỉ tắt server do app chạy. Ở chế độ hub (`view-url` / `config.json` `"mode": "hub"`) hoặc khi
/// có LaunchAgent của `terrarium connect` (plist bên dưới) thì app không tự bật server, chỉ dò: launchd giữ server
/// chạy. Mỗi lượt dò 10 giây cũng kiểm tra lại `view-url` để tự chuyển giữa đảo hub và đảo local.
@MainActor
final class ServerSupervisor {
    enum State { case off, starting, owned, external, missingNode, failing }

    private(set) var state: State = .off { didSet { if state != oldValue { onStateChange?() } } }
    var onStateChange: (() -> Void)?
    var onURLChange: ((URL, Bool) -> Void)?

    private(set) var url: URL
    private(set) var requiresAuth: Bool
    private let resolveURL: (() -> (url: URL, requiresAuth: Bool))?
    private let node: String?
    private let script: String?
    private var process: Process?
    private var timer: Timer?
    private var stopping = false
    private var failures = 0
    private var nextStartAt = Date.distantPast
    private var probing = false
    /// Số lượt dò liền nhau không ai trả lời trong khi có plist LaunchAgent hoặc đang ở chế độ hub.
    private var launchAgentMisses = 0
    /// 6 lượt × 10 s = 1 phút launchd vẫn chưa đưa server lên: báo `.failing` (app vẫn không tự bật server).
    private let launchAgentMaxMisses = 6

    private let checkInterval: TimeInterval = 10
    private let logFile = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/Logs/LiveWallpaper-server.log")
    /// lib/launchd.js: `~/Library/LaunchAgents/click.openlabs.terrarium.plist`.
    private let launchAgent = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/LaunchAgents/click.openlabs.terrarium.plist")
    private var launchAgentInstalled: Bool { FileManager.default.fileExists(atPath: launchAgent.path) }
    private var managedExternally: Bool { launchAgentInstalled || !requiresAuth || LocalAccess.isHubMode() }

    init(
        url: URL,
        requiresAuth: Bool = true,
        resolveURL: (() -> (url: URL, requiresAuth: Bool))? = nil
    ) {
        self.url = url
        self.requiresAuth = requiresAuth && LocalAccess.isControlLocal(url)
        self.resolveURL = resolveURL
        let defaults = UserDefaults.standard, info = Bundle.main.infoDictionary ?? [:]
        script = defaults.string(forKey: "server") ?? info["TerrariumServer"] as? String
        node = Self.findNode(defaults.string(forKey: "node") ?? info["TerrariumNode"] as? String)
    }

    /// Chỉ trông server trên máy này.
    var isLocal: Bool { LocalAccess.isLocal(url) }

    func start() {
        guard isLocal else { return }
        check()
        timer = Timer.scheduledTimer(withTimeInterval: checkInterval, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.check() }
        }
    }

    /// Tắt server do app chạy (khi thoát app).
    func stop() {
        timer?.invalidate()
        timer = nil
        stopping = true
        if let process, process.isRunning { process.terminate() }
        process = nil
    }

    // MARK: -

    private func refreshTarget() {
        guard let resolveURL else { return }
        let next = resolveURL()
        let nextAuth = next.requiresAuth && LocalAccess.isControlLocal(next.url)
        guard next.url != url || nextAuth != requiresAuth else { return }
        url = next.url
        requiresAuth = nextAuth
        launchAgentMisses = 0
        onURLChange?(url, requiresAuth)
    }

    private func check() {
        refreshTarget()
        let targetURL = url
        let sendSecret = requiresAuth && LocalAccess.isControlLocal(targetURL)
        if let process, process.isRunning {
            // Server của app đang chạy: đã trả lời thì coi như ổn, xoá đếm lỗi.
            probe(targetURL, sendSecret: sendSecret) { [weak self] up in
                guard let self, self.url == targetURL, up else { return }
                self.state = .owned
                self.failures = 0
            }
            return
        }
        guard !probing else { return }
        probing = true
        probe(targetURL, sendSecret: sendSecret) { [weak self] up in
            guard let self else { return }
            self.probing = false
            guard self.url == targetURL else { return }
            if up { self.launchAgentMisses = 0; self.state = .external; return }
            // Ở chế độ hub hoặc có LaunchAgent: launchd bật (và bật lại) server; app chỉ đợi lượt dò sau.
            // Quá lâu không ai trả lời thì báo lỗi.
            if self.managedExternally {
                self.launchAgentMisses += 1
                self.state = self.launchAgentMisses >= self.launchAgentMaxMisses ? .failing : .starting
                return
            }
            self.launchAgentMisses = 0
            if self.script != nil { self.launch() }
            else { self.state = .off }
        }
    }

    private func probe(_ targetURL: URL, sendSecret: Bool, _ done: @escaping @MainActor (Bool) -> Void) {
        var request = URLRequest(url: targetURL)
        request.timeoutInterval = 2
        request.httpMethod = "HEAD"
        if sendSecret, let secret = LocalAccess.secret() { request.setValue(secret, forHTTPHeaderField: LocalAccess.header) }
        URLSession.shared.dataTask(with: request) { _, response, _ in
            // Trả lời gì cũng là có server, kể cả 401 (chưa có file bí mật, hoặc bí mật của bản cài khác): không chạy
            // thêm server thứ hai giành cổng.
            let up = response is HTTPURLResponse
            DispatchQueue.main.async { MainActor.assumeIsolated { done(up) } }
        }.resume()
    }

    private func launch() {
        guard let script else { return }
        guard let node else { state = .missingNode; return }
        guard Date() >= nextStartAt else { state = .failing; return }

        let p = Process()
        p.executableURL = URL(fileURLWithPath: node)
        p.arguments = [script]
        p.currentDirectoryURL = URL(fileURLWithPath: script).deletingLastPathComponent()
        var env = ProcessInfo.processInfo.environment
        env["PORT"] = String(url.port ?? 4317)
        p.environment = env
        if let log = openLog() {
            p.standardOutput = log
            p.standardError = log
        }
        p.terminationHandler = { [weak self] _ in
            DispatchQueue.main.async { MainActor.assumeIsolated { self?.exited(p) } }
        }
        do {
            try p.run()
            process = p
            state = .starting
        } catch {
            NSLog("LiveWallpaper: không chạy được server: \(error)")
            backOff()
        }
    }

    private func exited(_ p: Process) {
        guard process === p else { return }
        process = nil
        if stopping { return }
        backOff()
        // Bật lại ngay khi tới hạn, không đợi lượt hỏi kế tiếp.
        DispatchQueue.main.asyncAfter(deadline: .now() + max(0, nextStartAt.timeIntervalSinceNow) + 0.1) {
            [weak self] in MainActor.assumeIsolated { self?.check() }
        }
    }

    /// 3 s, 6 s, 12 s, … tối đa 60 s giữa hai lần bật lại.
    private func backOff() {
        failures += 1
        let wait = min(60, 3 * pow(2, Double(failures - 1)))
        nextStartAt = Date().addingTimeInterval(wait)
        state = .failing
    }

    private func openLog() -> FileHandle? {
        let fm = FileManager.default
        try? fm.createDirectory(at: logFile.deletingLastPathComponent(), withIntermediateDirectories: true)
        // Giữ log gọn: quá 1 MB thì bắt đầu lại.
        if let size = (try? fm.attributesOfItem(atPath: logFile.path))?[.size] as? Int, size > 1_000_000 {
            try? fm.removeItem(at: logFile)
        }
        if !fm.fileExists(atPath: logFile.path) { fm.createFile(atPath: logFile.path, contents: nil) }
        guard let handle = try? FileHandle(forWritingTo: logFile) else { return nil }
        handle.seekToEndOfFile()
        return handle
    }

    /// App mở từ Finder không có PATH của shell: dùng đường dẫn ghi lúc build, rồi tới các chỗ hay cài node.
    private static func findNode(_ recorded: String?) -> String? {
        let candidates = [recorded, "/opt/homebrew/bin/node", "/usr/local/bin/node", "/usr/bin/node"].compactMap { $0 }
        return candidates.first { FileManager.default.isExecutableFile(atPath: $0) }
    }
}

/// SEC-12 (lib/local-auth.js): server local chỉ trả lời request có bí mật lần cài (header) hoặc cookie phiên web, và
/// chỉ với tên máy `localhost` (127.0.0.1 và [::1] bị 403 vì cookie gắn với tên máy).
/// Ở chế độ hub (GĐ6c Task 5-6), daemon mở thêm cổng chỉ-xem trên `127.0.0.1:<viewPort>` (không dùng bí mật hay
/// cookie) và ghi URL vào `~/.claude-terrarium/view-url`.
enum LocalAccess {
    static let header = "X-Terrarium-Secret"
    /// `~/.claude-terrarium/local-secret` (0600), server tạo ở lần chạy đầu.
    static let secretFile = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent(".claude-terrarium/local-secret")
    /// `~/.claude-terrarium/view-url` (0600), daemon ghi khi cổng chỉ-xem đang nghe ở chế độ hub.
    static let viewURLFile = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent(".claude-terrarium/view-url")
    /// `~/.claude-terrarium/config.json`: kiểm tra `"mode": "hub"` để không tự bật server local.
    static let configFile = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent(".claude-terrarium/config.json")

    /// Bí mật lần cài, hoặc nil khi server chưa tạo (hay file không phải do server ghi).
    static func secret() -> String? {
        guard let text = try? String(contentsOf: secretFile, encoding: .utf8) else { return nil }
        let s = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return s.count == 64 && s.allSatisfy { "0123456789abcdef".contains($0) } ? s : nil
    }

    /// Kiểm tra nghiêm ngặt URL chỉ-xem: chỉ nhận `http://127.0.0.1:<port>/...` (không user/password, không host khác).
    static func parseViewURL(_ raw: String) -> URL? {
        let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !s.isEmpty,
              let parts = URLComponents(string: s),
              parts.scheme == "http",
              parts.host == "127.0.0.1",
              parts.user == nil,
              parts.password == nil,
              parts.percentEncodedUser == nil,
              parts.percentEncodedPassword == nil,
              let port = parts.port,
              (1...65535).contains(port),
              let url = parts.url else { return nil }
        return url
    }

    /// URL cổng chỉ-xem từ `~/.claude-terrarium/view-url`, hoặc nil nếu không có / không hợp lệ.
    static func viewURL() -> URL? {
        guard let text = try? String(contentsOf: viewURLFile, encoding: .utf8) else { return nil }
        return parseViewURL(text)
    }

    /// Đang ở chế độ hub: có `view-url` hợp lệ hoặc `config.json` ghi `"mode": "hub"` (hoặc bản cũ có `token`).
    static func isHubMode() -> Bool {
        if viewURL() != nil { return true }
        guard let data = try? Data(contentsOf: configFile),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return false }
        if let mode = json["mode"] as? String { return mode == "hub" }
        return (json["token"] as? String).map { !$0.isEmpty } ?? false
    }

    static func isLocal(_ url: URL) -> Bool { ["localhost", "127.0.0.1", "::1", "[::1]"].contains(url.host ?? "") }

    /// Cổng điều khiển local cần bí mật (`http://localhost`); cổng chỉ-xem (`127.0.0.1`) không cần bí mật.
    static func isControlLocal(_ url: URL) -> Bool { url.scheme == "http" && url.host == "localhost" }

    /// 127.0.0.1 / [::1] → localhost, giữ cổng, đường dẫn và query.
    static func localhostURL(_ url: URL) -> URL {
        guard let host = url.host, ["127.0.0.1", "::1", "[::1]"].contains(host),
              var parts = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return url }
        parts.host = "localhost"
        return parts.url ?? url
    }

    /// GET /open kèm bí mật: server đặt cookie phiên web rồi chuyển (302) về `/`.
    static func openRequest(for url: URL, secret: String) -> URLRequest {
        var parts = URLComponents(url: url, resolvingAgainstBaseURL: false) ?? URLComponents()
        parts.path = "/open"
        parts.query = nil
        var request = URLRequest(url: parts.url ?? url)
        request.setValue(secret, forHTTPHeaderField: header)
        return request
    }
}
