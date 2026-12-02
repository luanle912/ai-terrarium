import Foundation

/// Giữ server terrarium (`node server.js`) chạy cùng app: mở app là đủ, không cần terminal hay Claude Code.
/// Cứ 10 giây hỏi thử URL; không ai trả lời thì tự chạy server của repo đã cài app (đường dẫn ghi trong Info.plist
/// lúc build). Server do app chạy mà chết thì bật lại, giãn dần tới 60 giây. Đã có server khác (plugin, chạy tay) thì
/// để yên. Thoát app chỉ tắt server do app chạy. Có LaunchAgent của `terrarium connect` (plist bên dưới) thì app không
/// tự bật server, chỉ dò: launchd giữ server chạy.
@MainActor
final class ServerSupervisor {
    enum State { case off, starting, owned, external, missingNode, failing }

    private(set) var state: State = .off { didSet { if state != oldValue { onStateChange?() } } }
    var onStateChange: (() -> Void)?

    private let url: URL
    private let node: String?
    private let script: String?
    private var process: Process?
    private var timer: Timer?
    private var stopping = false
    private var failures = 0
    private var nextStartAt = Date.distantPast
    private var probing = false
    /// Số lượt dò liền nhau không ai trả lời trong khi có plist LaunchAgent.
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

    init(url: URL) {
        self.url = url
        let defaults = UserDefaults.standard, info = Bundle.main.infoDictionary ?? [:]
        script = defaults.string(forKey: "server") ?? info["TerrariumServer"] as? String
        node = Self.findNode(defaults.string(forKey: "node") ?? info["TerrariumNode"] as? String)
    }

    /// Chỉ trông server trên máy này.
    var isLocal: Bool { LocalAccess.isLocal(url) }

    func start() {
        guard isLocal, script != nil else { return }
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

    private func check() {
        if let process, process.isRunning {
            // Server của app đang chạy: đã trả lời thì coi như ổn, xoá đếm lỗi.
            probe { [weak self] up in
                guard let self, up else { return }
                self.state = .owned
                self.failures = 0
            }
            return
        }
        guard !probing else { return }
        probing = true
        probe { [weak self] up in
            guard let self else { return }
            self.probing = false
            if up { self.launchAgentMisses = 0; self.state = .external; return }
            // launchd bật (và bật lại) server; app chỉ đợi lượt dò sau. Quá lâu không ai trả lời thì báo lỗi.
            if self.launchAgentInstalled {
                self.launchAgentMisses += 1
                self.state = self.launchAgentMisses >= self.launchAgentMaxMisses ? .failing : .starting
                return
            }
            self.launchAgentMisses = 0
            self.launch()
        }
    }

    private func probe(_ done: @escaping @MainActor (Bool) -> Void) {
        var request = URLRequest(url: url)
        request.timeoutInterval = 2
        request.httpMethod = "HEAD"
        if let secret = LocalAccess.secret() { request.setValue(secret, forHTTPHeaderField: LocalAccess.header) }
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
enum LocalAccess {
    static let header = "X-Terrarium-Secret"
    /// `~/.claude-terrarium/local-secret` (0600), server tạo ở lần chạy đầu.
    static let secretFile = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent(".claude-terrarium/local-secret")

    /// Bí mật lần cài, hoặc nil khi server chưa tạo (hay file không phải do server ghi).
    static func secret() -> String? {
        guard let text = try? String(contentsOf: secretFile, encoding: .utf8) else { return nil }
        let s = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return s.count == 64 && s.allSatisfy { "0123456789abcdef".contains($0) } ? s : nil
    }

    static func isLocal(_ url: URL) -> Bool { ["localhost", "127.0.0.1", "::1", "[::1]"].contains(url.host ?? "") }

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
