'use strict';
// The text of every server-built hub page (welcome, /device, /me, /me/delete, /admin, sign-in refusals, error pages)
// in the 7 languages of the web page. Exports:
//   LANGS                          ['vi', 'en', 'ja', 'ko', 'zh', 'es', 'th']
//   TABLES                         {lang: {key: text}}; every language has exactly the keys and {params} of vi
//   pickLang(acceptLanguage)       -> lang: the first of LANGS the Accept-Language header asks for, by q value
//                                  (region ignored: zh-TW -> zh), else 'en'
//   t(lang, key, params?)          -> text with {param} filled in (values as given: the caller escapes). An unknown
//                                  language reads English; an unknown key returns the key itself.
//   langOf(req)                    -> the language cookie (LANG_COOKIE, exactly one of LANGS) when the request has one,
//                                  else pickLang of its Accept-Language header (QA H-09)
//   LANG_COOKIE                    'tr_lang': set by a server page's language link (?lang=xx, server.js); not HttpOnly,
//                                  so the world page can set the same choice
//   LANG_NAMES                     {lang: the language's own name} for the language switch
//   has(key)                       -> whether the key exists
//   formatDate(lang, ms, {time}?)  -> the date (and with time: true, the time and " UTC") in the language's style
//   relTime(lang, ms, now)         -> "just now", "3 minutes ago", "in 5 hours", "yesterday"… then the date
// Text with a count has a `...One` key for 1 where English needs it; the other languages repeat the same sentence.

const LANGS = ['vi', 'en', 'ja', 'ko', 'zh', 'es', 'th'];
const LOCALES = { vi: 'vi-VN', en: 'en-GB', ja: 'ja-JP', ko: 'ko-KR', zh: 'zh-CN', es: 'es-ES', th: 'th-TH' };

const en = {
  'page.foot': 'Each AI coding agent at work is a character on your island',
  'page.justNow': 'just now',
  'page.cancel': 'Cancel',
  'page.language': 'Language',
  'page.loading': 'Loading AI Terrarium…',
  'welcome.title': 'Welcome',
  'welcome.heading': 'One sky, many islands',
  'welcome.text': 'Every machine running AI coding agents is a small island with a pixel office. Sign in to watch ' +
    "everyone's islands at work. The hub only receives filtered status: no session names, no folders, no command " +
    'contents.',
  'welcome.signedOut': 'You are signed out. Sign in again whenever you like.',
  'welcome.signIn': 'Sign in with Google',

  'device.formTitle': 'Pair a machine',
  'device.formHint': 'Run this command on the computer where your AI coding agent works. The connector prints a pairing code there: type it below.',
  'device.codeLabel': 'Pairing code',
  'device.next': 'Continue',
  'device.confirmTitle': 'Let this machine in?',
  'device.confirmDoc': 'Approve machine',
  'device.nameLabel': 'Machine',
  'device.osLabel': 'System',
  'device.connectorLabel': 'Connector',
  'device.fromLabel': 'Asked from',
  'device.codeShown': 'Code on your machine',
  'device.agoNow': 'Asked just now',
  'device.agoOne': 'Asked 1 minute ago',
  'device.ago': 'Asked {n} minutes ago',
  'device.unknown': 'unknown',
  'device.warn': 'Only approve if you just ran the connect --hub command (or pressed "Join the world" in the local app) on your own machine and it shows this same code.',
  'device.approve': 'Approve',
  'device.deny': 'Deny',
  'device.approved': '{name} will connect in a few seconds.',
  'device.toMe': 'Go to my page',
  'device.denied': 'That machine will not be connected.',
  'device.error.wrongCode': 'That code is wrong or has expired.',
  'device.error.locked': 'Too many wrong codes. Code entry is blocked for an hour.',
  'device.error.waitlist': 'You are on the waitlist: once a place opens, your island is made and you can pair machines.',
  'device.limitTitle': 'Machine limit reached',
  'device.limit': 'Your island already has {n} machines. Revoke one on your page first.',
  'device.os.macos': 'Mac',
  'device.os.windows': 'Windows',
  'device.os.linux': 'Linux',
  'device.os.other': 'Other',

  'me.title': 'My island',
  'me.signOut': 'Sign out',
  'me.island': 'Your island',
  'me.islandName': 'Island name',
  'me.color': 'Island colour',
  'me.colorHint': "Everyone sees it on your island's sheet, and as the dot by your island in the list while your island is online.",
  'me.colorName.coral': 'Coral',
  'me.colorName.orange': 'Orange',
  'me.colorName.yellow': 'Yellow',
  'me.colorName.green': 'Green',
  'me.colorName.teal': 'Teal',
  'me.colorName.blue': 'Blue',
  'me.colorName.violet': 'Violet',
  'me.colorName.pink': 'Pink',
  'me.save': 'Save',
  'me.renamesLeftOne': '1 rename left today',
  'me.renamesLeft': '{n} renames left today',
  'me.renamesNone': 'No renames left today. You can rename again {wait}.',
  'me.privateTitle': 'Private',
  'me.privateOn': 'Your island is private: others see it on the list, but not its agents.',
  'me.privateOff': 'Your island is public: signed-in members see its agents.',
  'me.makePrivate': 'Make private',
  'me.makePublic': 'Make public',
  'me.hidden': 'An admin has hidden your island from the list.',
  'me.hiddenReason': 'Reason: {reason}',
  'me.removal': 'Your island had no activity for a long time and was due for removal on {date}. This visit keeps it.',
  'me.waitlist': 'The hub is full. You are number {n} on the waitlist; your island is made once a place opens.',
  'me.machines': 'Machines',
  'me.pairNew': 'Pair a machine',
  'me.noMachines': 'No machines yet.',
  'me.noMachinesAgain': 'No machines are paired now, so your island shows no agents until you pair one again.',
  'me.noMachinesHow': 'To pair one, run this on the computer where your AI coding agent works, then type the code it shows under "Pair a machine":',
  'me.devicesFull': 'Your island has {n} machines, the most it can have. Revoke one to pair a new one.',
  'me.devicesLeftOne': '1 more machine can be paired.',
  'me.devicesLeft': '{n} more machines can be paired.',
  'me.state.sending': 'Sending',
  'me.state.private': 'Private',
  'me.state.offline': 'Offline',
  'me.state.waiting': 'Waiting for its first data',
  'me.state.connecting': 'Waiting to connect',
  'me.pendingMeta': 'Approved: waiting for the machine to connect, which usually takes a few seconds. Once it has, reload this page to rename or revoke it. If it does not connect, the approval lapses {wait}.',
  'me.pairedAt': 'Paired',
  'me.lastSent': 'last sent',
  'me.neverSent': 'never sent',
  'me.rename': 'Rename',
  'me.renameOpen': 'Rename…',
  'me.revoke': 'Revoke',
  'me.revokeTitle': 'Revoke {name}?',
  'me.revokeWarn': 'It stops sending at once and its agents leave your island. To use it again you will have to pair it again.',
  'me.machineName': 'Machine name',
  'me.notices': 'Notices',
  'me.markRead': 'Mark all read',
  'me.notice.device_added': 'A new machine was paired: {name}. Not you? Revoke it below.',
  'me.notice.removal_soon': 'Your island will be removed soon unless you visit or a machine sends.',
  'me.notice.island_hidden': 'An admin hid your island.',
  'me.notice.island_unhidden': 'Your island is visible again.',
  'me.notice.island_renamed': 'An admin renamed your island to {name}.',
  'me.notice.island_deleted': 'An admin removed your island; you have a new one.',
  'me.notice.island_granted': 'A place opened: your island is ready.',
  'me.done.saved': 'Saved.',
  'me.done.privateOn': 'Your island is now private: others no longer see its agents.',
  'me.done.privateOff': 'Your island is public again: members see its agents.',
  'me.done.deviceRenamed': 'Machine renamed.',
  'me.done.deviceRevoked': 'Machine revoked. It can no longer send; to use it again, pair it again.',
  'me.toWorld': 'Back to the world',
  'me.adminLink': 'Admin',
  'me.deleteLink': 'Delete my account',
  'me.deleteTitle': 'Delete your account?',
  'me.deleteDoc': 'Delete account',
  'me.deleteWarn': 'Your island, its layout and every paired machine are deleted and you are signed out. This ' +
    'cannot be undone, and this Google account cannot sign up again for 7 days.',
  'me.deleteType': 'Type your island name ({name}) to confirm.',
  'me.deleteTypeNoIsland': 'Type "delete" to confirm.',
  'me.deleteButton': 'Delete my account',
  'me.back': 'Back',
  'me.leftTitle': 'Account deleted',
  'me.left': 'Your island and machines are gone, and you are signed out. This Google account can sign up again after {date}.',
  'me.toStart': 'Back to the start',
  'me.error.name.too_short': 'Names need at least 3 characters.',
  'me.error.name.too_long': 'Names have at most 24 characters.',
  'me.error.name.bad_chars': 'Use letters, digits, single spaces and - . _ only.',
  'me.error.name.banned_word': 'That name is not allowed.',
  'me.error.name.mixed_script': 'Use letters from one alphabet only: this name mixes two (for example a Cyrillic letter among Latin ones).',
  'me.error.device.too_short': 'Give the machine a name.',
  'me.error.device.too_long': 'Machine names have at most 32 characters.',
  'me.error.device.bad_chars': 'Use letters, digits, single spaces and - . _ only.',
  'me.error.name_taken': 'Another island has that name.',
  'me.error.name_held': 'That name was dropped recently and is held for 7 days.',
  'me.error.rate_limited': 'You renamed your island 3 times today. You can rename it again {wait} ({time}).',
  'me.error.confirm_mismatch': 'That is not your island name. Nothing was deleted.',
  'me.error.no_device': 'That machine is not on your island.',
  'me.error.no_island': 'You do not have an island yet.',
  'me.error.invalid': 'That value is not valid.',

  'admin.title': 'Admin',
  'admin.search': 'Search',
  'admin.searchLabel': 'Island name, email or id',
  'admin.reports': 'Open reports',
  'admin.noReports': 'No open reports.',
  'admin.islands': 'Islands',
  'admin.users': 'People',
  'admin.audit': 'Recent actions',
  'admin.none': 'Nothing found.',
  'admin.resolve': 'Resolve',
  'admin.hide': 'Hide',
  'admin.unhide': 'Show again',
  'admin.rename': 'Rename from pool',
  'admin.delete': 'Delete island',
  'admin.ban': 'Ban',
  'admin.unban': 'Lift ban',
  'admin.reasonLabel': 'Reason',
  'admin.visible': 'visible',
  'admin.private': 'private',
  'admin.hiddenFor': 'hidden: {reason}',
  'admin.hiddenBanned': 'hidden: account banned',
  'admin.devicesOne': '1 machine',
  'admin.devices': '{n} machines',
  'admin.waitlist': 'waitlist',
  'admin.noIsland': 'no island',
  'admin.banned': 'banned',
  'admin.admin': 'admin',
  'admin.created': 'created',
  'admin.seen': 'seen',
  'admin.more': 'More',
  'admin.reason.name': 'Inappropriate island name',
  'admin.reason.sign': 'Inappropriate sign on the island',
  'admin.reason.abuse': 'Harassment or abuse',
  'admin.reason.other': 'Something else',
  'admin.done.hide': 'Island hidden. Its owner sees the reason.',
  'admin.done.unhide': 'Island shown again.',
  'admin.done.rename': 'Island renamed to {name}.',
  'admin.done.delete': 'Island deleted. Its owner gets a new island on the next visit.',
  'admin.done.ban': 'Account banned: its sessions and machines are cut off.',
  'admin.done.unban': 'Ban lifted.',
  'admin.done.resolve': 'Report resolved.',
  'admin.confirm.deleteTitle': 'Delete the island {name}?',
  'admin.confirm.delete': 'Owner: {email}. Its layout, drafts and paired machines are deleted, and it disappears for everyone at once. The owner keeps the account and gets a new island with a pool name on the next visit. This cannot be undone.',
  'admin.confirm.renameTitle': 'Rename {name} from the pool?',
  'admin.confirm.rename': 'Owner: {email}. The island gets a free name from the pool at random and the owner gets a notice. The old name is held for 7 days, so nobody can take it.',
  'admin.confirm.banTitle': 'Ban {email}?',
  'admin.confirm.ban': 'Their sessions end, every paired machine is revoked and their island is hidden. They cannot sign in again until the ban is lifted. The reason goes into the audit log.',
  'admin.col.island': 'Island',
  'admin.col.owner': 'Owner',
  'admin.col.state': 'State',
  'admin.col.actions': 'Actions',
  'admin.col.person': 'Person',
  'admin.col.flags': 'Flags',
  'admin.col.note': 'Note',
  'admin.col.when': 'When',
  'admin.col.who': 'By',
  'admin.col.action': 'Action',
  'admin.col.target': 'Target',
  'admin.col.detail': 'Detail',
  'admin.col.ip': 'IP',
  'admin.system': 'the hub (automatic)',
  'admin.action.island_hidden': 'hid an island',
  'admin.action.island_unhidden': 'showed an island again',
  'admin.action.island_renamed': 'renamed an island',
  'admin.action.island_removed': 'removed an island',
  'admin.action.island_private': 'made an island private / public',
  'admin.action.account_removed': 'removed an account',
  'admin.action.user_banned': 'banned an account',
  'admin.action.user_unbanned': 'lifted a ban',
  'admin.action.report_resolved': 'resolved a report',
  'admin.action.device_approved': 'approved a machine',
  'admin.action.device_denied': 'denied a machine',
  'admin.action.device_paired': 'paired a machine',
  'admin.action.device_revoked': 'revoked a machine',
  'admin.detail.by_hide': 'closed by hiding the island',
  'admin.detail.by_delete': 'closed by deleting the island',
  'admin.detail.by_ban': 'closed by banning the owner',
  'admin.detail.private_on': 'made private',
  'admin.detail.private_off': 'made public',
  'admin.forbiddenTitle': 'Admins only',
  'admin.forbidden': "This page is for the hub's admins.",
  'admin.error.invalid': 'That value is not valid (a reason needs 1 to 200 characters).',
  'admin.error.reason': 'Give a reason of 1 to 200 characters. The account was not banned.',
  'admin.error.not_found': 'Not found.',
  'admin.error.admin_target': 'An admin cannot ban, hide or delete another admin.',
  'admin.error.not_banned': 'That account is not banned.',
  'admin.error.no_free_name': 'The name pool has no free name left.',

  'auth.bannedTitle': 'Account blocked',
  'auth.banned': 'This account has been blocked on this hub.',
  'auth.deletedTitle': 'Account recently deleted',
  'auth.deleted': 'This account was deleted. You can sign up again after {date}.',
  'auth.signupTitle': 'Too many new accounts',
  'auth.signup': 'Too many new accounts were made from this network today. Try again tomorrow.',

  'error.title.notFound': 'Not found',
  'error.title.slowDown': 'Slow down a little',
  'error.title.noEntry': 'Cannot get in',
  'error.title.hubDown': 'The hub has a problem',
  'error.title.wrong': 'Something is not right',
  'error.msg.not_allowed': 'This account is not allowed to sign in to the hub.',
  'error.msg.login_expired': 'The sign-in has expired. Try signing in again.',
  'error.msg.other_browser': 'Signing in must start and end in the same browser. Start again from the beginning.',
  'error.msg.sign_in_failed': 'Google could not confirm this sign-in. Try again.',
  'error.msg.no_google': 'The hub could not reach Google. Try again in a few minutes.',
  'error.msg.too_many': 'You are going a little fast. Wait a moment and try again.',
  'error.msg.not_signed_in': 'You are not signed in.',
  'error.msg.forbidden': 'Your session has changed. Reload the page and try again.',
  'error.msg.not_found': 'There is no such page.',
  'error.later': 'Try again in a few minutes.',
  'error.restart': 'Start again from the beginning.',
  'error.signInAgain': 'Sign in again',
  'error.toWorld': 'Back to the world',

  // /privacy and /terms (FR-L2, launch plan Task 1). Source: docs/policy/*-vi.md.
  'page.privacy': 'Privacy',
  'page.terms': 'Terms',
  'page.links': 'About this hub',
  'page.updated': 'Last updated {date}',
  'page.translation': 'This is a translation. Where it differs from the Vietnamese original, the Vietnamese version prevails.',
  'privacy.title': 'Privacy policy',
  'privacy.intro': 'AI Terrarium is a hub where everyone has a pixel island, and the AI coding agents on their machines appear on it as characters. This page says what the hub receives, what it keeps, who sees what, and for how long. Everything here describes what the hub\'s code does.',
  'privacy.s1.title': 'What the hub stores',
  'privacy.s1.body': 'In its database, for each account, the hub keeps:\n' +
    '- Your Google account: its ID and your email address. The hub does not keep your Google name or picture.\n' +
    '- A random secret of your account, encrypted, used to make project aliases (section 4).\n' +
    '- Your island: its name, colour, the layout you built (with the previous version and the draft you are editing), whether it is private, and how many times you renamed it today.\n' +
    '- Your paired machines: each one\'s name (set by the hub, which you can change), its operating system, the connector version, the agent vendors it has seen (for example claude, codex), when it was paired and when it last sent. Machine tokens are stored only as hashes.\n' +
    '- For the 10 minutes a pairing code lives: the operating system, connector version and IP address of the machine asking to pair, so the approval page can show them to you (the connector sends no machine name).\n' +
    '- Your sign-in sessions: only a hash of the cookie, with when it was made and last used.\n' +
    '- The IP address your account was created from (for IPv6, its whole /64 block), to limit new accounts per place per day.\n' +
    '- Reports you send about an island (reason and note), notices for you, and your place on the waitlist if the hub is full.\n' +
    '- An admin log: admin actions and sensitive ones (pairing or revoking a machine, turning private on or off, removing an island or an account, bans), with when, who, on what, and the IP address.\n' +
    'Agent states (thinking, using a tool, waiting…) and project aliases are held only in the hub\'s memory while your machines send; they are never written to the database.',
  'privacy.restricted': 'This hub only accepts some Google Workspace domains, so it also keeps your Google refresh token, encrypted, to check every hour that your account still belongs to the domain. When your account is deleted or banned, the hub hands the token back to Google.',
  'privacy.s2.title': 'What leaves your machine',
  'privacy.s2.body': 'The connector on your machine sends the hub only a status packet (packet v1), built from a fixed list of fields:\n' +
    '- For each agent (at most 32): a 16-character code hashed from the agent\'s session, the code of its parent if it is a sub-agent, its state (starting, thinking, using a tool, talking, waiting for you, idle, done, error), the kind of tool (read, edit, shell, search, web, MCP, sub-agent, other), why it waits (permission, question, input) and its project alias.\n' +
    '- Which agent vendors are running (claude, codex, opencode, gemini, antigravity), a packet number, the connector version, and a random code that changes each time the connector starts.\n' +
    '- When you pair a machine: its operating system and the connector version. The connector sends no hostname or machine name; the hub names the machine (for example "Mac 1") and you can rename it.\n' +
    'The hub ignores any other field. As with any website, the hub and Cloudflare see your machine\'s IP address when it connects.',
  'privacy.s3.title': 'What never leaves your machine',
  'privacy.s3.body': 'Your prompts, the agents\' answers, tool inputs and results, file names and paths, project and repository names, model names, session IDs, your hostname and your email on the machine are never sent to the hub.',
  'privacy.s4.title': 'Project aliases and their limit',
  'privacy.s4.body': 'So that the agents of one project stand together in one zone of your island, the connector hashes the repository\'s name (its git origin address, or else its folder name) with HMAC-SHA256 under your account\'s secret, and sends only the first 16 characters. Other viewers only see the zone\'s letter (A, B, C…), never the alias.\n' +
    'The limit: that secret is made and kept by the hub (encrypted with the hub\'s key), and the hub hands it to the connector when you pair a machine. So whoever controls the hub\'s server, sees the aliases in its memory and unlocks the secret with the hub\'s key, could hash the names of public repositories to guess which projects you work on. Private or unusual names are much harder to guess. If you need full secrecy, use Local mode: then nothing is sent.',
  'privacy.s5.title': 'Who sees what',
  'privacy.s5.body': '- Everyone signed in to the hub: your island\'s name, its layout (with the words on its signs), whether it is online, how many agents are busy, and for each agent its state, kind of tool, parent and zone letter. While your island is private, they see only that it is private, and no agents.\n' +
    '- Only you: your email, your machines and their details, your layout draft and your notices.\n' +
    '- The hub\'s admins (the emails in the hub\'s settings): everyone\'s email and island, machine counts, reports with their notes, and the admin log with IP addresses. They do not see anyone\'s prompts or projects, because the hub does not have them.\n' +
    '- The owner of a reported island is not told who reported it.\n' +
    'The hub\'s pages carry no ads, no analytics and no trackers.',
  'privacy.s6.title': 'How long things are kept',
  'privacy.s6.body': '- {signin}\n' +
    '- A machine that sends nothing for {device} days is revoked; a revoked machine is deleted 30 days later.\n' +
    '- An island that no machine sent from, and whose owner did not visit the hub, for {idle} days is removed together with the account (email included). An island that was never paired and never built is removed after 14 days without a visit. Your page warns you 7 days before.\n' +
    '- The IP address an account was created from: 30 days. The admin log: 180 days, the IP addresses in it: 30 days.\n' +
    '- Resolved reports: 180 days. Read notices: 30 days. A name an island dropped is held for 7 days, so nobody can pose as it.\n' +
    '- Copies of the database: the 48 most recent copies are kept and older ones are deleted whenever a new one is made (one is made every hour and after the events listed next, so this is usually about two days); the copy taken before each hub update is kept at most 30 days, and the server\'s nightly backup (which holds these copies) 14 days. Within a minute of every account deletion, island removal, machine revoke or ban, the hub asks for a fresh copy.\n' +
    '- The hub\'s request log: each line has the time, the method, the path (never the query), the status, the duration, and a 12-character tag hashed from the IP address with a key made anew at every start and kept only in memory, so the address cannot be read back. The log rotates by size (3 files of 10 MB).',
  'privacy.s6.session': 'Sign-in sessions end after {session} days without use, and at most 180 days after you signed in.',
  'privacy.s6.sessionRestricted': 'Sign-in sessions end 7 days after you signed in (after 24 hours if Google gave no refresh token).',
  'privacy.s7.title': 'Deleting your account, and going private',
  'privacy.s7.body': '- To delete your account, open My island, choose "Delete my account" and type your island\'s name to confirm. Your island, layout, machines, tokens, sessions, notices, the reports you sent and your email are deleted from the database at once. For 7 days that Google account cannot sign up again; meanwhile the hub keeps only a hash of its Google ID, not the email. The admin log keeps your lines (with an account number, no email) until they expire after 180 days, and older copies of the database expire as section 6 says.\n' +
    '- To go private, choose "Make private" on My island, or run terrarium private on on your machine. The hub still receives packets, to know the machine is online, but drops every agent, so nobody sees yours.\n' +
    '- To cut a machine off, choose "Revoke" next to it on My island, or run terrarium disconnect on that machine.',
  'privacy.s8.title': 'Third parties',
  'privacy.s8.body': '- Google, for signing in. The hub reads from Google your account ID, your email and whether the email is verified; Google also sends your name, which the hub does not store.\n' +
    '- Google Fonts: the pages load their fonts from Google\'s servers, so your browser connects to Google when it opens a page.\n' +
    '- Cloudflare: every connection to the hub passes through Cloudflare (encryption in transit, protection from attacks), so Cloudflare sees your IP address and the addresses you open.\n' +
    '- Open-Meteo: only if you turn on real weather and type a city, your browser asks open-meteo.com directly; the hub never sees the city.',
  'privacy.google': 'The hub asks Google only for the sign-in scopes openid, email and profile, and reads no other Google data: not your Gmail, Drive, contacts or calendar. What it receives from Google is used only to sign you in and to decide whether this hub accepts your account; it is never sold, never used for ads and never used to train AI models. AI Terrarium\'s use and transfer of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements. You can remove the hub\'s access to your Google account at any time at myaccount.google.com/permissions.',
  'privacy.s9.title': 'Cookies and browser storage',
  'privacy.s9.body': 'The hub sets only its own cookies, none for ads or tracking:\n' +
    '- tr_sess: your sign-in session (scripts cannot read it).\n' +
    '- tr_login, tr_next, tr_consent: only while you sign in with Google; they last 10 minutes.\n' +
    '- tr_flash: a short notice after you send a form; it lasts 60 seconds.\n' +
    '- tr_lang: the language you chose; it lasts a year.\n' +
    'The world page also keeps a few settings (language, weather, guides you closed…) in your browser\'s storage; they are not sent to the hub.',
  'privacy.s10.title': 'Contact',
  'privacy.contactEmail': 'For questions about your data or about these pages, write to the hub\'s operator:',
  'privacy.contactIssues': 'For questions about your data or about these pages, open an issue on the project\'s GitHub page. Do not put your email or other personal data there: to delete your data, delete your account yourself, as section 7 of the privacy policy says.',
  'terms.title': 'Terms of use',
  'terms.intro': 'By signing in to and using AI Terrarium you agree to these terms. They go together with the privacy policy.',
  'terms.s1.title': 'What the hub is',
  'terms.s1.body': 'AI Terrarium is a shared place: every account has a pixel island, the AI coding agents on your machines appear on it as characters, and everyone signed in can watch each other\'s islands. The hub is free and run by its operator.',
  'terms.s2.title': 'Your account',
  'terms.s2.body': '- You sign in with a Google account whose email is verified and which this hub accepts. Each account has one island.\n' +
    '- When the hub is full, newcomers join a waitlist; when a place opens, it is kept for you for 14 days.\n' +
    '- One IP address can create at most 5 new accounts a day.\n' +
    '- You are responsible for the machines you pair and what they send. Approve only a pairing code you have just made yourself. An island has at most 5 machines.',
  'terms.s3.title': 'Island names and signs',
  'terms.s3.body': '- A name has 3 to 24 characters: letters of one alphabet, digits, spaces and - . _\n' +
    '- No profanity, insults or hate, and no names that pose as the hub or its admins. Signs and all other words in your layout follow the same rules.\n' +
    '- You can rename your island 3 times a day. A name you drop is held for 7 days, so nobody else can take it.',
  'terms.s4.title': 'What you must not do',
  'terms.s4.body': '- Pose as someone else, as the hub or as its admins.\n' +
    '- Use names, signs or reports to harass, to spread hate or to post sexual content.\n' +
    '- Try to overload the hub, get around its limits, probe it for weaknesses, or reach data that is not yours.\n' +
    '- Create accounts in bulk, or use a machine\'s token for anything but sending that machine\'s status.',
  'terms.s5.title': 'Moderation',
  'terms.s5.body': '- Members can report an island. Admins can hide an island, rename it to a default name, delete it, and ban an account; every such action is logged.\n' +
    '- After an admin deletes your island, you get a new default island on your next visit. A ban disconnects your machines and stops you signing in; it stays even if the account is deleted, and a banned account cannot delete itself.',
  'terms.s6.title': 'Your machines',
  'terms.s6.body': '- The hub only receives status from your machines: it does not run commands, load code or change settings on them.\n' +
    '- A machine token expires after {device} days without use, and you can revoke a machine at any time.',
  'terms.s7.title': 'Leaving',
  'terms.s7.body': '- You can delete your account at any time on My island. The same Google account can sign up again 7 days later.\n' +
    '- An island and its account are removed after {idle} days without activity (see the privacy policy).',
  'terms.s8.title': 'No warranty',
  'terms.s8.body': 'The hub is provided as is, without any warranty. It may be slow, stop, be reset or close, and data may be lost (copies are kept only as the privacy policy says). As far as the law allows, the operator is not liable for any loss that comes from using the hub.',
  'terms.s9.title': 'Changes and contact',
  'terms.s9.body': 'These terms may change; the date at the top says when they last did.',
};

const vi = {
  'page.foot': 'Mỗi agent AI lập trình đang làm việc là một nhân vật trên đảo của bạn',
  'page.justNow': 'vừa xong',
  'page.cancel': 'Huỷ',
  'page.language': 'Ngôn ngữ',
  'page.loading': 'Đang tải AI Terrarium…',
  'welcome.title': 'Chào mừng',
  'welcome.heading': 'Một bầu trời, nhiều hòn đảo',
  'welcome.text': 'Mỗi máy chạy agent AI lập trình là một hòn đảo nhỏ có văn phòng pixel. Đăng nhập để thấy đảo của mọi ' +
    'người cùng làm việc. Hub chỉ nhận trạng thái đã lọc: không tên session, không thư mục, không nội dung lệnh.',
  'welcome.signedOut': 'Bạn đã đăng xuất. Muốn vào lại thì cứ đăng nhập bất cứ lúc nào.',
  'welcome.signIn': 'Đăng nhập bằng Google',

  'device.formTitle': 'Nối máy',
  'device.formHint': 'Chạy lệnh này trên máy tính bạn dùng agent lập trình AI. Bộ kết nối sẽ in ra mã nối máy ngay trên máy đó; nhập mã ấy vào ô bên dưới.',
  'device.codeLabel': 'Mã nối máy',
  'device.next': 'Tiếp tục',
  'device.confirmTitle': 'Cho máy này vào?',
  'device.confirmDoc': 'Duyệt máy',
  'device.nameLabel': 'Máy',
  'device.osLabel': 'Hệ điều hành',
  'device.connectorLabel': 'Bộ kết nối',
  'device.fromLabel': 'Gửi từ',
  'device.codeShown': 'Mã trên máy của bạn',
  'device.agoNow': 'Vừa gửi',
  'device.agoOne': 'Gửi 1 phút trước',
  'device.ago': 'Gửi {n} phút trước',
  'device.unknown': 'không rõ',
  'device.warn': 'Chỉ duyệt nếu chính bạn vừa chạy lệnh connect --hub (hoặc bấm "Tham gia thế giới" trong ứng dụng cục bộ) trên máy của mình, và máy đó đang hiện đúng mã này.',
  'device.approve': 'Duyệt',
  'device.deny': 'Từ chối',
  'device.approved': '{name} sẽ kết nối sau vài giây.',
  'device.toMe': 'Đến trang của tôi',
  'device.denied': 'Máy đó sẽ không được kết nối.',
  'device.error.wrongCode': 'Mã này sai hoặc đã hết hạn.',
  'device.error.locked': 'Bạn nhập sai mã quá nhiều lần. Ô nhập mã bị khoá trong một giờ.',
  'device.error.waitlist': 'Bạn đang trong danh sách chờ: khi có chỗ, đảo của bạn sẽ được tạo và bạn có thể nối máy.',
  'device.limitTitle': 'Đã đủ số máy',
  'device.limit': 'Đảo của bạn đã có {n} máy. Hãy thu hồi bớt một máy trên trang của bạn trước.',
  'device.os.macos': 'Mac',
  'device.os.windows': 'Windows',
  'device.os.linux': 'Linux',
  'device.os.other': 'Khác',

  'me.title': 'Đảo của tôi',
  'me.signOut': 'Đăng xuất',
  'me.island': 'Đảo của bạn',
  'me.islandName': 'Tên đảo',
  'me.color': 'Màu đảo',
  'me.colorHint': 'Mọi người đều thấy màu này trên bảng thông tin đảo của bạn, và ở chấm cạnh tên đảo trong danh sách khi đảo đang trực tuyến.',
  'me.colorName.coral': 'San hô',
  'me.colorName.orange': 'Cam',
  'me.colorName.yellow': 'Vàng',
  'me.colorName.green': 'Xanh lá',
  'me.colorName.teal': 'Xanh ngọc',
  'me.colorName.blue': 'Xanh dương',
  'me.colorName.violet': 'Tím',
  'me.colorName.pink': 'Hồng',
  'me.save': 'Lưu',
  'me.renamesLeftOne': 'Hôm nay còn 1 lần đổi tên',
  'me.renamesLeft': 'Hôm nay còn {n} lần đổi tên',
  'me.renamesNone': 'Hôm nay bạn đã hết lượt đổi tên. Bạn có thể đổi tiếp {wait}.',
  'me.privateTitle': 'Riêng tư',
  'me.privateOn': 'Đảo của bạn đang riêng tư: người khác thấy đảo trong danh sách nhưng không thấy các agent.',
  'me.privateOff': 'Đảo của bạn đang công khai: thành viên đã đăng nhập thấy các agent trên đảo.',
  'me.makePrivate': 'Chuyển sang riêng tư',
  'me.makePublic': 'Chuyển sang công khai',
  'me.hidden': 'Quản trị viên đã ẩn đảo của bạn khỏi danh sách.',
  'me.hiddenReason': 'Lý do: {reason}',
  'me.removal': 'Đảo của bạn đã lâu không hoạt động nên sẽ bị gỡ vào {date}. Lần ghé này giữ đảo lại cho bạn.',
  'me.waitlist': 'Hub đã đầy. Bạn đứng thứ {n} trong danh sách chờ; đảo của bạn sẽ được tạo khi có chỗ.',
  'me.machines': 'Máy',
  'me.pairNew': 'Nối máy',
  'me.noMachines': 'Chưa có máy nào.',
  'me.noMachinesAgain': 'Hiện không còn máy nào được nối, nên đảo của bạn sẽ không có agent nào cho đến khi bạn nối lại một máy.',
  'me.noMachinesHow': 'Để nối máy, hãy chạy lệnh này trên máy tính bạn dùng agent lập trình AI, rồi nhập mã nó hiện ra ở mục "Nối máy":',
  'me.devicesFull': 'Đảo của bạn đã có {n} máy, mức tối đa. Hãy thu hồi một máy để nối máy mới.',
  'me.devicesLeftOne': 'Bạn còn nối được 1 máy nữa.',
  'me.devicesLeft': 'Bạn còn nối được {n} máy nữa.',
  'me.state.sending': 'Đang gửi',
  'me.state.private': 'Riêng tư',
  'me.state.offline': 'Ngoại tuyến',
  'me.state.waiting': 'Đang chờ dữ liệu đầu tiên',
  'me.state.connecting': 'Đang chờ kết nối',
  'me.pendingMeta': 'Đã duyệt: đang chờ máy kết nối, thường chỉ mất vài giây. Khi máy đã kết nối, hãy tải lại trang này để đổi tên hoặc thu hồi máy. Nếu máy không kết nối, lượt duyệt sẽ hết hạn {wait}.',
  'me.pairedAt': 'Nối lúc',
  'me.lastSent': 'gửi lần cuối',
  'me.neverSent': 'chưa gửi lần nào',
  'me.rename': 'Đổi tên',
  'me.renameOpen': 'Đổi tên…',
  'me.revoke': 'Thu hồi',
  'me.revokeTitle': 'Thu hồi {name}?',
  'me.revokeWarn': 'Máy sẽ ngừng gửi ngay và các agent của nó rời khỏi đảo của bạn. Muốn dùng lại, bạn phải nối lại máy từ đầu.',
  'me.machineName': 'Tên máy',
  'me.notices': 'Thông báo',
  'me.markRead': 'Đánh dấu đã đọc hết',
  'me.notice.device_added': 'Một máy mới vừa được nối: {name}. Không phải bạn? Thu hồi máy đó ở bên dưới.',
  'me.notice.removal_soon': 'Đảo của bạn sắp bị gỡ nếu bạn không ghé lại hoặc không có máy nào gửi dữ liệu.',
  'me.notice.island_hidden': 'Quản trị viên đã ẩn đảo của bạn.',
  'me.notice.island_unhidden': 'Đảo của bạn đã hiện lại.',
  'me.notice.island_renamed': 'Quản trị viên đã đổi tên đảo của bạn thành {name}.',
  'me.notice.island_deleted': 'Quản trị viên đã gỡ đảo cũ của bạn; bạn đã có một đảo mới.',
  'me.notice.island_granted': 'Đã có chỗ: đảo của bạn đã sẵn sàng.',
  'me.done.saved': 'Đã lưu.',
  'me.done.privateOn': 'Đảo của bạn đã chuyển sang riêng tư: người khác không còn thấy các agent nữa.',
  'me.done.privateOff': 'Đảo của bạn đã công khai trở lại: các thành viên lại thấy các agent.',
  'me.done.deviceRenamed': 'Đã đổi tên máy.',
  'me.done.deviceRevoked': 'Đã thu hồi máy. Máy đó không gửi được nữa; muốn dùng lại thì phải nối lại.',
  'me.toWorld': 'Về thế giới',
  'me.adminLink': 'Quản trị',
  'me.deleteLink': 'Xoá tài khoản của tôi',
  'me.deleteTitle': 'Xoá tài khoản của bạn?',
  'me.deleteDoc': 'Xoá tài khoản',
  'me.deleteWarn': 'Đảo, bố cục đảo và mọi máy đã nối sẽ bị xoá, và bạn sẽ bị đăng xuất. Việc này không hoàn tác ' +
    'được, và tài khoản Google này phải chờ 7 ngày mới đăng ký lại được.',
  'me.deleteType': 'Nhập tên đảo của bạn ({name}) để xác nhận.',
  'me.deleteTypeNoIsland': 'Nhập "delete" để xác nhận.',
  'me.deleteButton': 'Xoá tài khoản của tôi',
  'me.back': 'Quay lại',
  'me.leftTitle': 'Đã xoá tài khoản',
  'me.left': 'Đảo và các máy của bạn đã bị xoá, và bạn đã được đăng xuất. Bạn có thể đăng ký lại bằng tài khoản Google này sau ngày {date}.',
  'me.toStart': 'Về trang đầu',
  'me.error.name.too_short': 'Tên cần ít nhất 3 ký tự.',
  'me.error.name.too_long': 'Tên dài tối đa 24 ký tự.',
  'me.error.name.bad_chars': 'Chỉ dùng chữ, số, dấu cách đơn và - . _',
  'me.error.name.banned_word': 'Tên này không được phép.',
  'me.error.name.mixed_script': 'Chỉ dùng chữ của một bảng chữ cái: tên này trộn hai loại (ví dụ một chữ Kirin lẫn giữa chữ Latinh).',
  'me.error.device.too_short': 'Hãy đặt tên cho máy.',
  'me.error.device.too_long': 'Tên máy dài tối đa 32 ký tự.',
  'me.error.device.bad_chars': 'Chỉ dùng chữ, số, dấu cách đơn và - . _',
  'me.error.name_taken': 'Đã có đảo khác dùng tên này.',
  'me.error.name_held': 'Tên này vừa được bỏ và đang được giữ trong 7 ngày.',
  'me.error.rate_limited': 'Hôm nay bạn đã đổi tên đảo 3 lần. Bạn có thể đổi tên tiếp {wait} (lúc {time}).',
  'me.error.confirm_mismatch': 'Đó không phải tên đảo của bạn. Chưa có gì bị xoá.',
  'me.error.no_device': 'Máy đó không thuộc đảo của bạn.',
  'me.error.no_island': 'Bạn chưa có đảo.',
  'me.error.invalid': 'Giá trị này không hợp lệ.',

  'admin.title': 'Quản trị',
  'admin.search': 'Tìm',
  'admin.searchLabel': 'Tên đảo, email hoặc id',
  'admin.reports': 'Báo cáo chưa xử lý',
  'admin.noReports': 'Không có báo cáo nào chưa xử lý.',
  'admin.islands': 'Đảo',
  'admin.users': 'Người dùng',
  'admin.audit': 'Thao tác gần đây',
  'admin.none': 'Không tìm thấy gì.',
  'admin.resolve': 'Đánh dấu đã xử lý',
  'admin.hide': 'Ẩn',
  'admin.unhide': 'Hiện lại',
  'admin.rename': 'Đổi sang tên trong kho',
  'admin.delete': 'Xoá đảo',
  'admin.ban': 'Khoá',
  'admin.unban': 'Mở khoá',
  'admin.reasonLabel': 'Lý do',
  'admin.visible': 'đang hiện',
  'admin.private': 'riêng tư',
  'admin.hiddenFor': 'đã ẩn: {reason}',
  'admin.hiddenBanned': 'đã ẩn: tài khoản bị khoá',
  'admin.devicesOne': '1 máy',
  'admin.devices': '{n} máy',
  'admin.waitlist': 'đang chờ',
  'admin.noIsland': 'chưa có đảo',
  'admin.banned': 'bị khoá',
  'admin.admin': 'quản trị',
  'admin.created': 'tạo lúc',
  'admin.seen': 'ghé lúc',
  'admin.more': 'Xem thêm',
  'admin.reason.name': 'Tên đảo không phù hợp',
  'admin.reason.sign': 'Bảng chữ trên đảo không phù hợp',
  'admin.reason.abuse': 'Quấy rối hoặc lạm dụng',
  'admin.reason.other': 'Lý do khác',
  'admin.done.hide': 'Đã ẩn đảo. Chủ đảo sẽ thấy lý do.',
  'admin.done.unhide': 'Đã hiện lại đảo.',
  'admin.done.rename': 'Đã đổi tên đảo thành {name}.',
  'admin.done.delete': 'Đã xoá đảo. Lần ghé tới, chủ đảo sẽ nhận một đảo mới.',
  'admin.done.ban': 'Đã khoá tài khoản: mọi phiên đăng nhập và máy của họ đã bị ngắt.',
  'admin.done.unban': 'Đã mở khoá tài khoản.',
  'admin.done.resolve': 'Đã đánh dấu báo cáo là đã xử lý.',
  'admin.confirm.deleteTitle': 'Xoá đảo {name}?',
  'admin.confirm.delete': 'Chủ đảo: {email}. Bố cục, bản nháp và các máy đã nối của đảo sẽ bị xoá, và đảo biến mất với mọi người ngay lập tức. Chủ đảo vẫn giữ tài khoản và sẽ nhận một đảo mới với tên trong kho ở lần ghé tới. Việc này không hoàn tác được.',
  'admin.confirm.renameTitle': 'Đổi tên đảo {name} sang tên trong kho?',
  'admin.confirm.rename': 'Chủ đảo: {email}. Đảo sẽ nhận ngẫu nhiên một tên còn trống trong kho và chủ đảo sẽ được báo. Tên cũ được giữ trong 7 ngày nên không ai lấy được.',
  'admin.confirm.banTitle': 'Khoá tài khoản {email}?',
  'admin.confirm.ban': 'Mọi phiên đăng nhập của họ sẽ kết thúc, mọi máy đã nối bị thu hồi và đảo của họ bị ẩn. Họ không đăng nhập lại được cho đến khi được mở khoá. Lý do sẽ được ghi vào nhật ký.',
  'admin.col.island': 'Đảo',
  'admin.col.owner': 'Chủ đảo',
  'admin.col.state': 'Trạng thái',
  'admin.col.actions': 'Thao tác',
  'admin.col.person': 'Người dùng',
  'admin.col.flags': 'Đánh dấu',
  'admin.col.note': 'Ghi chú',
  'admin.col.when': 'Thời điểm',
  'admin.col.who': 'Người làm',
  'admin.col.action': 'Thao tác',
  'admin.col.target': 'Đối tượng',
  'admin.col.detail': 'Chi tiết',
  'admin.col.ip': 'IP',
  'admin.system': 'hub (tự động)',
  'admin.action.island_hidden': 'ẩn đảo',
  'admin.action.island_unhidden': 'hiện lại đảo',
  'admin.action.island_renamed': 'đổi tên đảo',
  'admin.action.island_removed': 'gỡ đảo',
  'admin.action.island_private': 'chuyển đảo riêng tư / công khai',
  'admin.action.account_removed': 'xoá tài khoản',
  'admin.action.user_banned': 'khoá tài khoản',
  'admin.action.user_unbanned': 'mở khoá tài khoản',
  'admin.action.report_resolved': 'xử lý báo cáo',
  'admin.action.device_approved': 'duyệt máy',
  'admin.action.device_denied': 'từ chối máy',
  'admin.action.device_paired': 'nối máy',
  'admin.action.device_revoked': 'thu hồi máy',
  'admin.detail.by_hide': 'đã xử lý bằng cách ẩn đảo',
  'admin.detail.by_delete': 'đã xử lý bằng cách xoá đảo',
  'admin.detail.by_ban': 'đã xử lý bằng cách khoá chủ đảo',
  'admin.detail.private_on': 'chuyển sang riêng tư',
  'admin.detail.private_off': 'chuyển sang công khai',
  'admin.forbiddenTitle': 'Chỉ dành cho quản trị viên',
  'admin.forbidden': 'Trang này chỉ dành cho quản trị viên của hub.',
  'admin.error.invalid': 'Giá trị này không hợp lệ (lý do cần từ 1 đến 200 ký tự).',
  'admin.error.reason': 'Hãy ghi lý do, từ 1 đến 200 ký tự. Tài khoản chưa bị khoá.',
  'admin.error.not_found': 'Không tìm thấy.',
  'admin.error.admin_target': 'Quản trị viên không thể khoá, ẩn hay xoá một quản trị viên khác.',
  'admin.error.not_banned': 'Tài khoản này không bị khoá.',
  'admin.error.no_free_name': 'Kho tên đã hết tên trống.',

  'auth.bannedTitle': 'Tài khoản bị khoá',
  'auth.banned': 'Tài khoản này đã bị khoá trên hub này.',
  'auth.deletedTitle': 'Tài khoản vừa bị xoá',
  'auth.deleted': 'Tài khoản này đã bị xoá. Bạn có thể đăng ký lại sau {date}.',
  'auth.signupTitle': 'Quá nhiều tài khoản mới',
  'auth.signup': 'Hôm nay mạng này đã tạo quá nhiều tài khoản mới. Mai hãy thử lại.',

  'error.title.notFound': 'Không tìm thấy',
  'error.title.slowDown': 'Chậm lại một chút',
  'error.title.noEntry': 'Không vào được',
  'error.title.hubDown': 'Hub đang gặp sự cố',
  'error.title.wrong': 'Có gì đó chưa đúng',
  'error.msg.not_allowed': 'Tài khoản này không được phép đăng nhập vào hub.',
  'error.msg.login_expired': 'Lượt đăng nhập đã hết hạn. Thử đăng nhập lại.',
  'error.msg.other_browser': 'Đăng nhập phải bắt đầu và kết thúc trên cùng một trình duyệt. Thử lại từ đầu.',
  'error.msg.sign_in_failed': 'Google không xác nhận được lượt đăng nhập này. Thử lại.',
  'error.msg.no_google': 'Hub không liên lạc được với Google. Thử lại sau ít phút.',
  'error.msg.too_many': 'Bạn thao tác hơi nhanh. Đợi một chút rồi thử lại.',
  'error.msg.not_signed_in': 'Bạn chưa đăng nhập.',
  'error.msg.forbidden': 'Phiên làm việc đã đổi. Tải lại trang rồi thử lại.',
  'error.msg.not_found': 'Không có trang này.',
  'error.later': 'Thử lại sau ít phút.',
  'error.restart': 'Thử lại từ đầu.',
  'error.signInAgain': 'Đăng nhập lại',
  'error.toWorld': 'Về thế giới',

  // /privacy and /terms (FR-L2, launch plan Task 1). Source: docs/policy/*-vi.md.
  'page.privacy': 'Quyền riêng tư',
  'page.terms': 'Điều khoản',
  'page.links': 'Về hub này',
  'page.updated': 'Cập nhật ngày {date}',
  'page.translation': 'Đây là bản gốc tiếng Việt. Các bản dịch sang ngôn ngữ khác chỉ để dễ đọc; khi có chỗ khác nhau, bản tiếng Việt có giá trị.',
  'privacy.title': 'Chính sách riêng tư',
  'privacy.intro': 'AI Terrarium là một hub nơi mỗi người có một hòn đảo pixel, và các agent AI lập trình trên máy của họ hiện lên đảo thành nhân vật. Trang này nói rõ hub nhận gì, giữ gì, ai thấy gì và giữ trong bao lâu. Mọi điều ở đây mô tả đúng việc mã nguồn của hub làm.',
  'privacy.s1.title': 'Hub lưu những gì',
  'privacy.s1.body': 'Trong database, với mỗi tài khoản, hub giữ:\n' +
    '- Tài khoản Google: mã tài khoản và địa chỉ email. Hub không giữ tên hay ảnh Google của bạn.\n' +
    '- Một bí mật ngẫu nhiên của tài khoản, đã mã hoá, dùng để tạo mật danh project (mục 4).\n' +
    '- Đảo của bạn: tên, màu, layout bạn đã xây (kèm bản trước đó và bản nháp đang sửa), đảo có đang riêng tư không, và số lần đổi tên trong ngày.\n' +
    '- Các máy đã ghép: tên của từng máy (hub đặt sẵn, bạn đổi được), hệ điều hành, phiên bản connector, các hãng agent máy đã gặp (ví dụ claude, codex), lúc ghép và lúc gửi gần nhất. Token của máy chỉ được lưu dưới dạng băm.\n' +
    '- Trong 10 phút một mã ghép còn hiệu lực: hệ điều hành, phiên bản bộ kết nối và địa chỉ IP của máy đang xin ghép, để trang duyệt cho bạn xem (bộ kết nối không gửi tên máy).\n' +
    '- Phiên đăng nhập: chỉ lưu bản băm của cookie, cùng lúc tạo và lúc dùng gần nhất.\n' +
    '- Địa chỉ IP lúc tạo tài khoản (với IPv6 là cả khối /64), để giới hạn số tài khoản mới mỗi ngày từ một nơi.\n' +
    '- Báo cáo bạn gửi về một đảo (lý do và ghi chú), các thông báo gửi cho bạn, và chỗ của bạn trong danh sách chờ nếu hub đã đầy.\n' +
    '- Nhật ký quản trị: việc của admin và các việc nhạy cảm (ghép máy, thu hồi máy, bật hay tắt riêng tư, gỡ đảo hay tài khoản, khoá tài khoản), ghi lúc nào, ai làm, làm với cái gì và địa chỉ IP.\n' +
    'Trạng thái của agent (đang nghĩ, đang dùng tool, đang chờ…) và mật danh project chỉ nằm trong bộ nhớ của hub khi máy bạn đang gửi; chúng không bao giờ được ghi vào database.',
  'privacy.restricted': 'Hub này chỉ nhận một số tên miền Google Workspace, nên hub giữ thêm refresh token Google của bạn (đã mã hoá) để mỗi giờ kiểm tra tài khoản vẫn thuộc tên miền đó. Khi tài khoản bị xoá hay bị khoá, hub trả token lại cho Google.',
  'privacy.s2.title': 'Dữ liệu rời máy của bạn',
  'privacy.s2.body': 'Connector trên máy bạn chỉ gửi lên hub một gói trạng thái (gói v1), dựng từ một danh sách trường cố định:\n' +
    '- Với mỗi agent (tối đa 32): một mã 16 ký tự băm từ phiên của agent, mã của agent cha nếu đó là agent con, trạng thái (khởi động, đang nghĩ, dùng tool, đang nói, chờ bạn, rảnh, xong, lỗi), loại tool (đọc, sửa, shell, tìm kiếm, web, MCP, agent con, khác), lý do chờ (xin phép, câu hỏi, chờ nhập) và mật danh project.\n' +
    '- Các hãng agent đang chạy (claude, codex, opencode, gemini, antigravity), số thứ tự của gói, phiên bản connector, và một mã ngẫu nhiên đổi mỗi lần connector khởi động.\n' +
    '- Lúc ghép máy: hệ điều hành và phiên bản connector. Connector không gửi hostname hay tên máy; hub tự đặt tên (ví dụ "Mac 1") và bạn đổi được.\n' +
    'Hub bỏ qua mọi trường khác. Như với mọi trang web, hub và Cloudflare thấy địa chỉ IP của máy khi nó kết nối.',
  'privacy.s3.title': 'Dữ liệu không bao giờ rời máy',
  'privacy.s3.body': 'Prompt của bạn, câu trả lời của agent, đầu vào và kết quả của tool, tên và đường dẫn file, tên project và repo, tên model, mã phiên, hostname và email trên máy bạn không bao giờ được gửi lên hub.',
  'privacy.s4.title': 'Mật danh project và giới hạn của nó',
  'privacy.s4.body': 'Để các agent của cùng một project đứng chung một khu trên đảo, connector băm tên repo (địa chỉ origin của git, nếu không có thì tên thư mục) bằng HMAC-SHA256 với bí mật của tài khoản bạn, rồi chỉ gửi 16 ký tự đầu. Người xem khác chỉ thấy chữ cái của khu (A, B, C…), không bao giờ thấy mật danh.\n' +
    'Giới hạn: bí mật đó do hub tạo và giữ (mã hoá bằng khoá của hub), và hub trao nó cho connector lúc ghép máy. Vì vậy ai nắm được máy chủ của hub, thấy được mật danh trong bộ nhớ và mở được bí mật bằng khoá của hub, có thể băm thử tên các repo công khai để đoán bạn đang làm project nào. Tên repo riêng tư hay hiếm gặp thì khó đoán hơn nhiều. Nếu cần kín tuyệt đối, hãy dùng chế độ Local: khi đó không có gì được gửi đi.',
  'privacy.s5.title': 'Ai thấy gì',
  'privacy.s5.body': '- Mọi người đã đăng nhập vào hub: tên đảo của bạn, layout (cả chữ trên các biển), đảo có online không, bao nhiêu agent đang bận, và với từng agent: trạng thái, loại tool, agent cha và chữ cái của khu. Khi đảo đang riêng tư, họ chỉ thấy đảo đang riêng tư, không thấy agent nào.\n' +
    '- Chỉ bạn: email của bạn, các máy và thông tin của chúng, bản nháp layout và thông báo của bạn.\n' +
    '- Admin của hub (các email trong cấu hình của hub): email và đảo của mọi người, số máy, các báo cáo kèm ghi chú, và nhật ký quản trị kèm địa chỉ IP. Admin không thấy prompt hay project của ai, vì hub không có những thứ đó.\n' +
    '- Chủ một đảo bị báo cáo không được biết ai đã báo cáo.\n' +
    'Các trang của hub không có quảng cáo, không có công cụ phân tích hay theo dõi.',
  'privacy.s6.title': 'Giữ trong bao lâu',
  'privacy.s6.body': '- {signin}\n' +
    '- Máy không gửi gì trong {device} ngày thì bị thu hồi; máy đã thu hồi bị xoá hẳn sau 30 ngày.\n' +
    '- Đảo không có máy nào gửi và chủ không ghé hub trong {idle} ngày thì bị gỡ cùng cả tài khoản (gồm cả email). Đảo chưa từng ghép máy và chưa xây gì thì bị gỡ sau 14 ngày bạn không ghé. Trang của bạn báo trước 7 ngày.\n' +
    '- Địa chỉ IP lúc tạo tài khoản: 30 ngày. Nhật ký quản trị: 180 ngày, riêng địa chỉ IP trong đó: 30 ngày.\n' +
    '- Báo cáo đã xử lý: 180 ngày. Thông báo đã đọc: 30 ngày. Tên đảo vừa bị bỏ được giữ 7 ngày để không ai mạo danh.\n' +
    '- Bản sao database: hub giữ 48 bản sao mới nhất và xoá các bản cũ hơn mỗi khi tạo bản mới (mỗi giờ tạo một bản, thêm một bản sau mỗi việc kể ngay sau đây, nên thường là khoảng hai ngày); bản chụp trước mỗi lần cập nhật hub giữ tối đa 30 ngày, và bản sao lưu hằng đêm của máy chủ (chứa các bản sao này) giữ 14 ngày. Trong vòng một phút sau mỗi lần xoá tài khoản, gỡ đảo, thu hồi máy hay khoá tài khoản, hub xin tạo một bản sao mới.\n' +
    '- Nhật ký request của hub: mỗi dòng có thời điểm, phương thức, đường dẫn (không bao giờ có query), mã kết quả, thời gian xử lý, và một thẻ 12 ký tự băm từ địa chỉ IP bằng một khoá tạo mới mỗi lần hub khởi động và chỉ nằm trong bộ nhớ, nên không đọc lại được địa chỉ. Nhật ký xoay vòng theo dung lượng (3 file, mỗi file 10 MB).',
  'privacy.s6.session': 'Phiên đăng nhập hết hạn sau {session} ngày không dùng, và không quá 180 ngày kể từ lúc đăng nhập.',
  'privacy.s6.sessionRestricted': 'Phiên đăng nhập hết hạn 7 ngày sau lúc đăng nhập (sau 24 giờ nếu Google không cấp refresh token).',
  'privacy.s7.title': 'Xoá tài khoản và bật riêng tư',
  'privacy.s7.body': '- Xoá tài khoản: mở Đảo của tôi, chọn "Xoá tài khoản của tôi" rồi gõ tên đảo để xác nhận. Đảo, layout, máy, token, phiên, thông báo, các báo cáo bạn đã gửi và email của bạn bị xoá khỏi database ngay. Trong 7 ngày sau đó tài khoản Google ấy không đăng ký lại được; trong thời gian này hub chỉ giữ bản băm của mã tài khoản Google, không giữ email. Nhật ký quản trị vẫn giữ các dòng của bạn (chỉ có số hiệu tài khoản, không có email) tới khi hết hạn 180 ngày, và các bản sao database cũ hết hạn như ở mục 6.\n' +
    '- Bật riêng tư: chọn "Chuyển sang riêng tư" trên Đảo của tôi, hoặc chạy terrarium private on trên máy. Hub vẫn nhận gói để biết máy còn online nhưng bỏ hết agent, nên không ai thấy agent của bạn.\n' +
    '- Ngắt một máy: chọn "Thu hồi" bên cạnh máy đó trên Đảo của tôi, hoặc chạy terrarium disconnect trên chính máy đó.',
  'privacy.s8.title': 'Bên thứ ba',
  'privacy.s8.body': '- Google, để đăng nhập. Hub đọc từ Google mã tài khoản, email và việc email đã được xác minh chưa; Google cũng gửi tên của bạn nhưng hub không lưu.\n' +
    '- Google Fonts: các trang tải phông chữ từ máy chủ của Google, nên trình duyệt của bạn kết nối tới Google khi mở trang.\n' +
    '- Cloudflare: mọi kết nối tới hub đi qua Cloudflare (mã hoá đường truyền, chống tấn công), nên Cloudflare thấy địa chỉ IP và các địa chỉ trang bạn mở.\n' +
    '- Open-Meteo: chỉ khi bạn bật thời tiết thật và nhập một thành phố, trình duyệt của bạn hỏi thẳng open-meteo.com; hub không thấy tên thành phố.',
  'privacy.google': 'Hub chỉ xin Google các quyền đăng nhập openid, email và profile, và không đọc dữ liệu Google nào khác: không Gmail, Drive, danh bạ hay lịch của bạn. Những gì nhận từ Google chỉ dùng để đăng nhập cho bạn và xét xem hub có nhận tài khoản của bạn không; chúng không bao giờ bị bán, không dùng cho quảng cáo và không dùng để huấn luyện mô hình AI. Việc AI Terrarium sử dụng và chuyển giao thông tin nhận từ các API của Google tuân thủ Google API Services User Data Policy, kể cả các yêu cầu Limited Use. Bạn có thể gỡ quyền truy cập của hub vào tài khoản Google bất cứ lúc nào tại myaccount.google.com/permissions.',
  'privacy.s9.title': 'Cookie và bộ nhớ trình duyệt',
  'privacy.s9.body': 'Hub chỉ đặt cookie của chính nó, không có cookie quảng cáo hay theo dõi:\n' +
    '- tr_sess: phiên đăng nhập của bạn (script không đọc được).\n' +
    '- tr_login, tr_next, tr_consent: chỉ trong lúc đăng nhập bằng Google, sống 10 phút.\n' +
    '- tr_flash: một thông báo ngắn sau khi bạn gửi một biểu mẫu, sống 60 giây.\n' +
    '- tr_lang: ngôn ngữ bạn chọn, sống 1 năm.\n' +
    'Trang thế giới còn lưu vài cài đặt (ngôn ngữ, thời tiết, hướng dẫn đã đóng…) trong bộ nhớ của trình duyệt; chúng không được gửi lên hub.',
  'privacy.s10.title': 'Liên hệ',
  'privacy.contactEmail': 'Câu hỏi về dữ liệu của bạn hay về các trang này, hãy viết cho người vận hành hub:',
  'privacy.contactIssues': 'Câu hỏi về dữ liệu của bạn hay về các trang này, hãy mở một issue trên trang GitHub của dự án. Đừng ghi email hay dữ liệu cá nhân vào đó; muốn xoá dữ liệu, hãy tự xoá tài khoản như mục 7 của chính sách riêng tư.',
  'terms.title': 'Điều khoản sử dụng',
  'terms.intro': 'Khi đăng nhập và dùng AI Terrarium, bạn đồng ý với các điều khoản dưới đây. Chúng đi cùng chính sách riêng tư.',
  'terms.s1.title': 'Hub là gì',
  'terms.s1.body': 'AI Terrarium là một nơi chung: mỗi tài khoản có một hòn đảo pixel, các agent AI lập trình trên máy bạn hiện lên đảo thành nhân vật, và mọi người đã đăng nhập xem được đảo của nhau. Hub miễn phí và do người vận hành của nó tự chạy.',
  'terms.s2.title': 'Tài khoản',
  'terms.s2.body': '- Bạn đăng nhập bằng một tài khoản Google đã xác minh email và được hub này chấp nhận. Mỗi tài khoản có một đảo.\n' +
    '- Khi hub đầy, người mới vào danh sách chờ; khi có chỗ, chỗ đó được giữ cho bạn 14 ngày.\n' +
    '- Một địa chỉ IP tạo được tối đa 5 tài khoản mới mỗi ngày.\n' +
    '- Bạn chịu trách nhiệm về các máy mình ghép và những gì chúng gửi. Chỉ duyệt mã ghép mà chính bạn vừa tạo. Mỗi đảo có tối đa 5 máy.',
  'terms.s3.title': 'Tên đảo và chữ trên biển',
  'terms.s3.body': '- Tên đảo dài 3 đến 24 ký tự: chữ của một bảng chữ cái, số, dấu cách và - . _\n' +
    '- Không dùng từ tục tĩu, xúc phạm hay thù ghét, và không đặt tên mạo danh hub hay admin. Biển và mọi chữ trong layout theo cùng luật.\n' +
    '- Mỗi ngày bạn đổi tên đảo được 3 lần. Tên bạn vừa bỏ được giữ 7 ngày, người khác không lấy được.',
  'terms.s4.title': 'Những điều không được làm',
  'terms.s4.body': '- Mạo danh người khác, mạo danh hub hay admin.\n' +
    '- Dùng tên, biển hay báo cáo để quấy rối, gieo thù ghét hoặc đăng nội dung tình dục.\n' +
    '- Cố làm quá tải hub, lách giới hạn, dò lỗ hổng, hay truy cập dữ liệu không phải của mình.\n' +
    '- Tạo tài khoản hàng loạt, hoặc dùng token của một máy vào việc gì khác ngoài gửi trạng thái của chính máy đó.',
  'terms.s5.title': 'Kiểm duyệt',
  'terms.s5.body': '- Thành viên có thể báo cáo một đảo. Admin có thể ẩn đảo, đổi tên đảo về một tên mặc định, xoá đảo và khoá tài khoản; mọi việc như vậy đều được ghi nhật ký.\n' +
    '- Sau khi admin xoá đảo của bạn, lần ghé sau bạn nhận một đảo mặc định mới. Khi bị khoá, các máy của bạn bị ngắt và bạn không đăng nhập được; án khoá vẫn còn dù tài khoản bị xoá, và tài khoản đang bị khoá không tự xoá được.',
  'terms.s6.title': 'Máy của bạn',
  'terms.s6.body': '- Hub chỉ nhận trạng thái từ máy của bạn: hub không chạy lệnh, không tải mã và không đổi cấu hình trên máy bạn.\n' +
    '- Token của máy hết hạn sau {device} ngày không dùng, và bạn thu hồi một máy được bất cứ lúc nào.',
  'terms.s7.title': 'Rời hub',
  'terms.s7.body': '- Bạn xoá tài khoản được bất cứ lúc nào trên Đảo của tôi. Cùng tài khoản Google đó đăng ký lại được sau 7 ngày.\n' +
    '- Đảo và tài khoản không hoạt động {idle} ngày sẽ bị gỡ (xem chính sách riêng tư).',
  'terms.s8.title': 'Không bảo đảm',
  'terms.s8.body': 'Hub được cung cấp nguyên trạng, không kèm bất kỳ bảo đảm nào. Hub có thể chậm, ngừng, bị đặt lại hay đóng cửa, và dữ liệu có thể mất (bản sao chỉ được giữ như chính sách riêng tư nói). Trong phạm vi pháp luật cho phép, người vận hành không chịu trách nhiệm về thiệt hại phát sinh từ việc dùng hub.',
  'terms.s9.title': 'Thay đổi và liên hệ',
  'terms.s9.body': 'Các điều khoản này có thể thay đổi; ngày ở đầu trang cho biết lần thay đổi gần nhất.',
};

const ja = {
  'page.foot': '働いている AI コーディングエージェントひとつひとつが、あなたの島のキャラクターになります',
  'page.justNow': 'たった今',
  'page.cancel': 'キャンセル',
  'page.language': '言語',
  'page.loading': 'AI Terrarium を読み込んでいます…',
  'welcome.title': 'ようこそ',
  'welcome.heading': 'ひとつの空に、たくさんの島',
  'welcome.text': 'AI コーディングエージェントを動かすマシンはそれぞれ、ピクセルのオフィスがある小さな島です。サインインすると、' +
    'みんなの島が働く様子を見られます。ハブが受け取るのはフィルター済みの状態だけです。セッション名、フォルダー、' +
    'コマンドの内容は送られません。',
  'welcome.signedOut': 'サインアウトしました。いつでもまたサインインできます。',
  'welcome.signIn': 'Google でサインイン',

  'device.formTitle': 'マシンをペアリング',
  'device.formHint': 'AI コーディングエージェントが動いているコンピューターでこのコマンドを実行してください。コネクターがそこにペアリングコードを表示するので、下に入力してください。',
  'device.codeLabel': 'ペアリングコード',
  'device.next': '続ける',
  'device.confirmTitle': 'このマシンを追加しますか？',
  'device.confirmDoc': 'マシンを承認',
  'device.nameLabel': 'マシン',
  'device.osLabel': 'システム',
  'device.connectorLabel': 'コネクター',
  'device.fromLabel': '送信元',
  'device.codeShown': 'マシンに表示されたコード',
  'device.agoNow': 'たった今のリクエスト',
  'device.agoOne': '1 分前のリクエスト',
  'device.ago': '{n} 分前のリクエスト',
  'device.unknown': '不明',
  'device.warn': '自分のマシンで connect --hub コマンドを実行した（またはローカルアプリで「ワールドに参加」を押した）直後で、そのマシンに同じコードが表示されている場合だけ承認してください。',
  'device.approve': '承認',
  'device.deny': '拒否',
  'device.approved': '{name} は数秒で接続されます。',
  'device.toMe': '自分のページへ',
  'device.denied': 'そのマシンは接続されません。',
  'device.error.wrongCode': 'コードが間違っているか、期限が切れています。',
  'device.error.locked': '間違ったコードが多すぎます。コードの入力は 1 時間ブロックされます。',
  'device.error.waitlist': '待機リストに入っています。空きが出ると島が作られ、マシンをペアリングできるようになります。',
  'device.limitTitle': 'マシンの上限に達しました',
  'device.limit': 'あなたの島にはすでに {n} 台のマシンがあります。先に自分のページで 1 台を取り消してください。',
  'device.os.macos': 'Mac',
  'device.os.windows': 'Windows',
  'device.os.linux': 'Linux',
  'device.os.other': 'その他',

  'me.title': '自分の島',
  'me.signOut': 'サインアウト',
  'me.island': 'あなたの島',
  'me.islandName': '島の名前',
  'me.color': '島の色',
  'me.colorHint': 'この色はみんなに見えます。島のパネルに表示され、島がオンラインの間は一覧で島の名前の横の点にも表示されます。',
  'me.colorName.coral': 'コーラル',
  'me.colorName.orange': 'オレンジ',
  'me.colorName.yellow': '黄色',
  'me.colorName.green': '緑',
  'me.colorName.teal': 'ティール',
  'me.colorName.blue': '青',
  'me.colorName.violet': '紫',
  'me.colorName.pink': 'ピンク',
  'me.save': '保存',
  'me.renamesLeftOne': '今日あと 1 回名前を変更できます',
  'me.renamesLeft': '今日あと {n} 回名前を変更できます',
  'me.renamesNone': '今日の名前変更はもうできません。次は {wait}から変更できます。',
  'me.privateTitle': '非公開',
  'me.privateOn': 'あなたの島は非公開です。ほかの人には一覧に島が見えますが、エージェントは見えません。',
  'me.privateOff': 'あなたの島は公開中です。サインインしたメンバーにはエージェントが見えます。',
  'me.makePrivate': '非公開にする',
  'me.makePublic': '公開する',
  'me.hidden': '管理者があなたの島を一覧から非表示にしました。',
  'me.hiddenReason': '理由: {reason}',
  'me.removal': 'あなたの島は長い間動きがなく、{date} に削除される予定でした。今回の訪問で島は残ります。',
  'me.waitlist': 'ハブは満員です。あなたは待機リストの {n} 番目です。空きが出ると島が作られます。',
  'me.machines': 'マシン',
  'me.pairNew': 'マシンをペアリング',
  'me.noMachines': 'まだマシンがありません。',
  'me.noMachinesAgain': 'いまペアリングされているマシンはありません。もう一度ペアリングするまで、島にエージェントは表示されません。',
  'me.noMachinesHow': 'ペアリングするには、AI コーディングエージェントを使うコンピューターでこのコマンドを実行し、表示されたコードを「マシンをペアリング」で入力してください。',
  'me.devicesFull': '島のマシンは {n} 台で、上限に達しています。新しいマシンをペアリングするには、どれか 1 台を取り消してください。',
  'me.devicesLeftOne': 'あと 1 台ペアリングできます。',
  'me.devicesLeft': 'あと {n} 台ペアリングできます。',
  'me.state.sending': '送信中',
  'me.state.private': '非公開',
  'me.state.offline': 'オフライン',
  'me.state.waiting': '最初のデータを待っています',
  'me.state.connecting': '接続待ち',
  'me.pendingMeta': '承認済み: マシンの接続を待っています（通常は数秒です）。接続したらこのページを再読み込みすると、名前の変更や取り消しができます。接続しないままだと、承認は {wait}に失効します。',
  'me.pairedAt': 'ペアリング',
  'me.lastSent': '最終送信',
  'me.neverSent': '未送信',
  'me.rename': '名前を変更',
  'me.renameOpen': '名前を変更…',
  'me.revoke': '取り消す',
  'me.revokeTitle': '{name} の接続を取り消しますか？',
  'me.revokeWarn': 'すぐに送信が止まり、そのエージェントは島からいなくなります。また使うには、もう一度ペアリングが必要です。',
  'me.machineName': 'マシン名',
  'me.notices': 'お知らせ',
  'me.markRead': 'すべて既読にする',
  'me.notice.device_added': '新しいマシンがペアリングされました: {name}。心当たりがなければ、下で取り消してください。',
  'me.notice.removal_soon': '訪問するかマシンが送信しない限り、まもなく島は削除されます。',
  'me.notice.island_hidden': '管理者があなたの島を非表示にしました。',
  'me.notice.island_unhidden': 'あなたの島が再び表示されるようになりました。',
  'me.notice.island_renamed': '管理者があなたの島の名前を {name} に変更しました。',
  'me.notice.island_deleted': '管理者があなたの島を削除しました。新しい島が用意されています。',
  'me.notice.island_granted': '空きが出ました。あなたの島の準備ができました。',
  'me.done.saved': '保存しました。',
  'me.done.privateOn': '島を非公開にしました。ほかの人にはエージェントが見えなくなります。',
  'me.done.privateOff': '島を公開に戻しました。メンバーにエージェントが見えます。',
  'me.done.deviceRenamed': 'マシン名を変更しました。',
  'me.done.deviceRevoked': 'マシンの接続を取り消しました。もう送信できません。また使うには、もう一度ペアリングしてください。',
  'me.toWorld': 'ワールドに戻る',
  'me.adminLink': '管理',
  'me.deleteLink': 'アカウントを削除',
  'me.deleteTitle': 'アカウントを削除しますか？',
  'me.deleteDoc': 'アカウントの削除',
  'me.deleteWarn': '島、そのレイアウト、ペアリングしたすべてのマシンが削除され、サインアウトされます。元に戻すことは' +
    'できません。また、この Google アカウントは 7 日間再登録できません。',
  'me.deleteType': '確認のため、島の名前（{name}）を入力してください。',
  'me.deleteTypeNoIsland': '確認のため「delete」と入力してください。',
  'me.deleteButton': 'アカウントを削除',
  'me.back': '戻る',
  'me.leftTitle': 'アカウントを削除しました',
  'me.left': '島とマシンは削除され、サインアウトしました。この Google アカウントは {date} 以降に再登録できます。',
  'me.toStart': '最初のページへ',
  'me.error.name.too_short': '名前は 3 文字以上にしてください。',
  'me.error.name.too_long': '名前は 24 文字までです。',
  'me.error.name.bad_chars': '使えるのは文字、数字、単独のスペース、- . _ だけです。',
  'me.error.name.banned_word': 'その名前は使えません。',
  'me.error.name.mixed_script': '1 種類の文字だけを使ってください。この名前は 2 種類の文字が混ざっています（例: ラテン文字の中にキリル文字）。',
  'me.error.device.too_short': 'マシンに名前を付けてください。',
  'me.error.device.too_long': 'マシン名は 32 文字までです。',
  'me.error.device.bad_chars': '使えるのは文字、数字、単独のスペース、- . _ だけです。',
  'me.error.name_taken': 'その名前はほかの島が使っています。',
  'me.error.name_held': 'その名前は最近手放されたもので、7 日間保留されています。',
  'me.error.rate_limited': '今日はすでに島の名前を 3 回変更しました。次に変更できるのは {wait}（{time}）です。',
  'me.error.confirm_mismatch': '島の名前が違います。何も削除されていません。',
  'me.error.no_device': 'そのマシンはあなたの島にありません。',
  'me.error.no_island': 'まだ島がありません。',
  'me.error.invalid': 'その値は無効です。',

  'admin.title': '管理',
  'admin.search': '検索',
  'admin.searchLabel': '島の名前、メールアドレス、または ID',
  'admin.reports': '未対応の報告',
  'admin.noReports': '未対応の報告はありません。',
  'admin.islands': '島',
  'admin.users': 'ユーザー',
  'admin.audit': '最近の操作',
  'admin.none': '見つかりませんでした。',
  'admin.resolve': '対応済みにする',
  'admin.hide': '非表示',
  'admin.unhide': '再表示',
  'admin.rename': '名前プールから改名',
  'admin.delete': '島を削除',
  'admin.ban': '停止',
  'admin.unban': '停止を解除',
  'admin.reasonLabel': '理由',
  'admin.visible': '表示中',
  'admin.private': '非公開',
  'admin.hiddenFor': '非表示: {reason}',
  'admin.hiddenBanned': '非表示: アカウント停止中',
  'admin.devicesOne': 'マシン 1 台',
  'admin.devices': 'マシン {n} 台',
  'admin.waitlist': '待機中',
  'admin.noIsland': '島なし',
  'admin.banned': '停止中',
  'admin.admin': '管理者',
  'admin.created': '作成',
  'admin.seen': '最終訪問',
  'admin.more': 'もっと見る',
  'admin.reason.name': '不適切な島の名前',
  'admin.reason.sign': '島の看板が不適切',
  'admin.reason.abuse': '嫌がらせや不正利用',
  'admin.reason.other': 'その他の理由',
  'admin.done.hide': '島を非表示にしました。島の持ち主には理由が表示されます。',
  'admin.done.unhide': '島をまた表示しました。',
  'admin.done.rename': '島の名前を {name} に変更しました。',
  'admin.done.delete': '島を削除しました。持ち主は次に訪れたときに新しい島を受け取ります。',
  'admin.done.ban': 'アカウントを停止しました。セッションとマシンはすべて切断されました。',
  'admin.done.unban': '停止を解除しました。',
  'admin.done.resolve': '報告を処理済みにしました。',
  'admin.confirm.deleteTitle': '島「{name}」を削除しますか？',
  'admin.confirm.delete': '持ち主: {email}。レイアウト、下書き、ペアリング済みのマシンが削除され、すぐに全員から見えなくなります。持ち主のアカウントは残り、次に訪れたときにプールの名前で新しい島を受け取ります。元に戻せません。',
  'admin.confirm.renameTitle': '「{name}」をプールの名前に変更しますか？',
  'admin.confirm.rename': '持ち主: {email}。島にはプールの空いている名前がランダムに付き、持ち主に通知が届きます。古い名前は 7 日間保留され、誰も使えません。',
  'admin.confirm.banTitle': '{email} を停止しますか？',
  'admin.confirm.ban': 'セッションはすべて終了し、ペアリング済みのマシンはすべて取り消され、島は非表示になります。停止が解除されるまでサインインできません。理由は操作ログに残ります。',
  'admin.col.island': '島',
  'admin.col.owner': '持ち主',
  'admin.col.state': '状態',
  'admin.col.actions': '操作',
  'admin.col.person': 'ユーザー',
  'admin.col.flags': 'フラグ',
  'admin.col.note': 'メモ',
  'admin.col.when': '日時',
  'admin.col.who': '実行者',
  'admin.col.action': '操作',
  'admin.col.target': '対象',
  'admin.col.detail': '詳細',
  'admin.col.ip': 'IP',
  'admin.system': 'ハブ（自動）',
  'admin.action.island_hidden': '島を非表示',
  'admin.action.island_unhidden': '島を再表示',
  'admin.action.island_renamed': '島の名前を変更',
  'admin.action.island_removed': '島を削除',
  'admin.action.island_private': '島の公開設定を変更',
  'admin.action.account_removed': 'アカウントを削除',
  'admin.action.user_banned': 'アカウントを停止',
  'admin.action.user_unbanned': '停止を解除',
  'admin.action.report_resolved': '報告を処理',
  'admin.action.device_approved': 'マシンを承認',
  'admin.action.device_denied': 'マシンを拒否',
  'admin.action.device_paired': 'マシンをペアリング',
  'admin.action.device_revoked': 'マシンを取り消し',
  'admin.detail.by_hide': '島を非表示にして対応済み',
  'admin.detail.by_delete': '島を削除して対応済み',
  'admin.detail.by_ban': '持ち主を停止して対応済み',
  'admin.detail.private_on': '非公開にした',
  'admin.detail.private_off': '公開にした',
  'admin.forbiddenTitle': '管理者専用',
  'admin.forbidden': 'このページはハブの管理者専用です。',
  'admin.error.invalid': 'その値は無効です（理由は 1〜200 文字で入力してください）。',
  'admin.error.reason': '理由を 1〜200 文字で入力してください。アカウントはまだ停止されていません。',
  'admin.error.not_found': '見つかりません。',
  'admin.error.admin_target': '管理者はほかの管理者を停止、非表示、削除できません。',
  'admin.error.not_banned': 'そのアカウントは停止されていません。',
  'admin.error.no_free_name': '名前プールに空いている名前がありません。',

  'auth.bannedTitle': 'アカウントが停止されています',
  'auth.banned': 'このアカウントはこのハブで停止されています。',
  'auth.deletedTitle': '最近削除されたアカウント',
  'auth.deleted': 'このアカウントは削除されました。{date} 以降に再登録できます。',
  'auth.signupTitle': '新しいアカウントが多すぎます',
  'auth.signup': '今日はこのネットワークから作られた新しいアカウントが多すぎます。明日もう一度お試しください。',

  'error.title.notFound': '見つかりません',
  'error.title.slowDown': '少しゆっくりお願いします',
  'error.title.noEntry': '入れません',
  'error.title.hubDown': 'ハブで問題が起きています',
  'error.title.wrong': 'うまくいきませんでした',
  'error.msg.not_allowed': 'このアカウントはハブにサインインできません。',
  'error.msg.login_expired': 'サインインの有効期限が切れました。もう一度サインインしてください。',
  'error.msg.other_browser': 'サインインは同じブラウザーで始めて終える必要があります。最初からやり直してください。',
  'error.msg.sign_in_failed': 'Google がこのサインインを確認できませんでした。もう一度お試しください。',
  'error.msg.no_google': 'ハブが Google に接続できませんでした。数分後にもう一度お試しください。',
  'error.msg.too_many': '操作が少し速すぎます。少し待ってからもう一度お試しください。',
  'error.msg.not_signed_in': 'サインインしていません。',
  'error.msg.forbidden': 'セッションが変わりました。ページを再読み込みしてからもう一度お試しください。',
  'error.msg.not_found': 'そのページはありません。',
  'error.later': '数分後にもう一度お試しください。',
  'error.restart': '最初からやり直してください。',
  'error.signInAgain': 'もう一度サインイン',
  'error.toWorld': 'ワールドに戻る',

  // /privacy and /terms (FR-L2, launch plan Task 1). Source: docs/policy/*-vi.md.
  'page.privacy': 'プライバシー',
  'page.terms': '利用規約',
  'page.links': 'このハブについて',
  'page.updated': '最終更新: {date}',
  'page.translation': 'これは翻訳です。ベトナム語の原文と異なる場合は、ベトナム語版が優先されます。',
  'privacy.title': 'プライバシーポリシー',
  'privacy.intro': 'AI Terrarium は、一人ひとりがピクセルの島を持ち、各自のマシンで動く AI コーディングエージェントがその島のキャラクターとして現れるハブです。このページでは、ハブが何を受け取り、何を保存し、誰が何を見られ、どれだけの期間保存するかを説明します。ここに書いたことはすべて、ハブのコードが実際に行っていることです。',
  'privacy.s1.title': 'ハブが保存するもの',
  'privacy.s1.body': 'ハブはデータベースに、アカウントごとに次のものを保存します。\n' +
    '- Google アカウント: アカウント ID とメールアドレス。Google の名前や写真は保存しません。\n' +
    '- アカウントごとのランダムな秘密の値（暗号化済み）。プロジェクトの別名を作るのに使います（第 4 項）。\n' +
    '- あなたの島: 名前、色、作ったレイアウト（ひとつ前の版と編集中の下書きを含む）、非公開かどうか、今日の名前変更の回数。\n' +
    '- ペアリングしたマシン: それぞれの名前（ハブが付け、変更できます）、OS、コネクターのバージョン、見かけたエージェントの種類（例: claude、codex）、ペアリングした日時と最後に送信した日時。マシンのトークンはハッシュとしてのみ保存します。\n' +
    '- ペアリングコードが有効な 10 分間: ペアリングを求めているマシンの OS、コネクターのバージョン、IP アドレス。承認ページに表示するためです（コネクターはマシン名を送りません）。\n' +
    '- サインインのセッション: Cookie のハッシュと、作成日時・最終利用日時だけ。\n' +
    '- アカウントを作成したときの IP アドレス（IPv6 では /64 のブロック全体）。同じ場所から 1 日に作れる新規アカウントの数を制限するためです。\n' +
    '- あなたが島について送った報告（理由とメモ）、あなたへのお知らせ、ハブが満員のときの待機リストの順番。\n' +
    '- 管理ログ: 管理者の操作と重要な操作（マシンのペアリングや取り消し、非公開のオン・オフ、島やアカウントの削除、停止）を、いつ、誰が、何に対して行ったかと IP アドレスとともに記録します。\n' +
    'エージェントの状態（考え中、ツール使用中、待機中…）とプロジェクトの別名は、マシンが送信している間だけハブのメモリーにあり、データベースには一切書き込まれません。',
  'privacy.restricted': 'このハブは一部の Google Workspace ドメインだけを受け付けるため、アカウントがそのドメインに属しているかを 1 時間ごとに確認できるよう、Google のリフレッシュトークンも暗号化して保存します。アカウントが削除または停止されると、ハブはトークンを Google に返却します。',
  'privacy.s2.title': 'マシンから送られるもの',
  'privacy.s2.body': 'マシン上のコネクターがハブに送るのは、決められた項目だけで組み立てた状態パケット（パケット v1）だけです。\n' +
    '- 各エージェント（最大 32）について: エージェントのセッションから作った 16 文字のハッシュ、サブエージェントなら親のハッシュ、状態（起動中、考え中、ツール使用中、会話中、あなたの返事待ち、待機、完了、エラー）、ツールの種類（読み取り、編集、シェル、検索、Web、MCP、サブエージェント、その他）、待っている理由（許可、質問、入力）、プロジェクトの別名。\n' +
    '- 動いているエージェントの種類（claude、codex、opencode、gemini、antigravity）、パケットの通し番号、コネクターのバージョン、コネクターを起動するたびに変わるランダムな値。\n' +
    '- マシンをペアリングするとき: OS とコネクターのバージョン。コネクターはホスト名もマシン名も送りません。名前はハブが付け（例: 「Mac 1」）、あとで変更できます。\n' +
    'ほかの項目はすべて無視されます。どの Web サイトとも同じく、マシンが接続するとき、ハブと Cloudflare にはその IP アドレスが見えます。',
  'privacy.s3.title': 'マシンから決して出ないもの',
  'privacy.s3.body': 'あなたのプロンプト、エージェントの回答、ツールの入力と結果、ファイル名とパス、プロジェクト名とリポジトリ名、モデル名、セッション ID、ホスト名、マシン上のメールアドレスは、ハブに送られることはありません。',
  'privacy.s4.title': 'プロジェクトの別名とその限界',
  'privacy.s4.body': '同じプロジェクトのエージェントが島の同じエリアに集まるように、コネクターはリポジトリ名（git の origin のアドレス、なければフォルダー名）をアカウントの秘密の値で HMAC-SHA256 にかけ、先頭の 16 文字だけを送ります。ほかの人に見えるのはエリアの文字（A、B、C…）だけで、別名そのものは見えません。\n' +
    '限界: その秘密の値はハブが作って保存し（ハブの鍵で暗号化）、マシンをペアリングするときにコネクターへ渡します。そのため、ハブのサーバーを掌握し、メモリー上の別名を見て、ハブの鍵で秘密の値を復号できる人は、公開リポジトリの名前を試しにハッシュして、あなたがどのプロジェクトに取り組んでいるか推測できます。非公開の名前や珍しい名前は、はるかに推測しにくくなります。完全に秘密にしたい場合は Local モードを使ってください。その場合は何も送られません。',
  'privacy.s5.title': '誰が何を見られるか',
  'privacy.s5.body': '- ハブにサインインしている全員: 島の名前、レイアウト（看板の文字を含む）、オンラインかどうか、作業中のエージェントの数、各エージェントの状態、ツールの種類、親、エリアの文字。島が非公開の間は、非公開であることだけが見え、エージェントは見えません。\n' +
    '- あなただけ: あなたのメールアドレス、マシンとその情報、レイアウトの下書き、お知らせ。\n' +
    '- ハブの管理者（ハブの設定にあるメールアドレスの人）: 全員のメールアドレスと島、マシンの数、メモ付きの報告、IP アドレス付きの管理ログ。管理者にも誰かのプロンプトやプロジェクトは見えません。ハブがそれを持っていないからです。\n' +
    '- 報告された島の持ち主には、誰が報告したかは伝わりません。\n' +
    'ハブのページには広告も、分析ツールやトラッカーもありません。',
  'privacy.s6.title': '保存期間',
  'privacy.s6.body': '- {signin}\n' +
    '- {device} 日間何も送らないマシンは取り消され、取り消したマシンは 30 日後に完全に削除されます。\n' +
    '- どのマシンも送信せず、持ち主もハブを訪れないまま {idle} 日たった島は、アカウント（メールアドレスを含む）ごと削除されます。一度もペアリングせず、何も作っていない島は、訪問がないまま 14 日たつと削除されます。あなたのページで 7 日前にお知らせします。\n' +
    '- アカウント作成時の IP アドレス: 30 日。管理ログ: 180 日、その中の IP アドレス: 30 日。\n' +
    '- 対応済みの報告: 180 日。既読のお知らせ: 30 日。島が手放した名前は、なりすましを防ぐため 7 日間保留されます。\n' +
    '- データベースのコピー: 最新の 48 個のコピーを保存し、新しいコピーを作るたびにそれより古いものを削除します（コピーは 1 時間ごとと、次に挙げる操作のあとに作られるため、通常はおよそ 2 日分です）。ハブを更新する前に取るコピーは最長 30 日、それらを含むサーバーの夜間バックアップは 14 日保存されます。アカウントの削除、島の削除、マシンの取り消し、停止のあと 1 分以内に、ハブは新しいコピーを作るよう依頼します。\n' +
    '- ハブのリクエストログ: 各行には時刻、メソッド、パス（クエリは含みません）、結果コード、処理時間、そして IP アドレスから作った 12 文字のタグが入ります。タグの鍵はハブを起動するたびに作り直され、メモリーにしか置かれないため、アドレスを読み戻すことはできません。ログはサイズでローテーションします（10 MB のファイル 3 つ）。',
  'privacy.s6.session': 'サインインのセッションは、{session} 日間使わないと終了し、サインインから最長 180 日で終了します。',
  'privacy.s6.sessionRestricted': 'サインインのセッションは、サインインから 7 日で終了します（Google がリフレッシュトークンを出さなかった場合は 24 時間）。',
  'privacy.s7.title': 'アカウントの削除と非公開',
  'privacy.s7.body': '- アカウントを削除するには、「自分の島」を開いて「アカウントを削除」を選び、島の名前を入力して確定します。島、レイアウト、マシン、トークン、セッション、お知らせ、あなたが送った報告、メールアドレスは、すぐにデータベースから削除されます。その後 7 日間、その Google アカウントでは再登録できません。その間ハブが持つのは Google ID のハッシュだけで、メールアドレスは持ちません。管理ログにはあなたに関する行（アカウント番号のみ、メールアドレスなし）が 180 日の期限まで残り、古いデータベースのコピーは第 6 項のとおり期限切れになります。\n' +
    '- 非公開にするには、「自分の島」で「非公開にする」を選ぶか、マシンで terrarium private on を実行します。ハブはマシンがオンラインかを知るためにパケットを受け取り続けますが、エージェントはすべて捨てるため、誰にも見えません。\n' +
    '- マシンを切り離すには、「自分の島」でそのマシンの横の「取り消す」を選ぶか、そのマシンで terrarium disconnect を実行します。',
  'privacy.s8.title': '第三者',
  'privacy.s8.body': '- Google（サインイン）: ハブは Google からアカウント ID、メールアドレス、メールアドレスが確認済みかどうかを読み取ります。Google は名前も送ってきますが、ハブは保存しません。\n' +
    '- Google Fonts: ページのフォントは Google のサーバーから読み込むため、ページを開くとブラウザーは Google に接続します。\n' +
    '- Cloudflare: ハブへの接続はすべて Cloudflare を通ります（通信の暗号化、攻撃からの保護）。そのため Cloudflare にはあなたの IP アドレスと開いたアドレスが見えます。\n' +
    '- Open-Meteo: 実際の天気をオンにして都市名を入力したときだけ、ブラウザーが open-meteo.com に直接問い合わせます。ハブは都市名を見ません。',
  'privacy.google': 'ハブが Google に求めるのはサインイン用のスコープ openid、email、profile だけで、それ以外の Google のデータ（Gmail、ドライブ、連絡先、カレンダーなど）は読みません。Google から受け取った情報は、あなたをサインインさせ、このハブがあなたのアカウントを受け入れるかを判断するためだけに使います。販売せず、広告に使わず、AI モデルの学習にも使いません。AI Terrarium による Google API から受け取った情報の使用と転送は、Limited Use（限定使用）の要件を含め、Google API Services User Data Policy に準拠します。ハブによる Google アカウントへのアクセスは、myaccount.google.com/permissions でいつでも削除できます。',
  'privacy.s9.title': 'Cookie とブラウザーの保存領域',
  'privacy.s9.body': 'ハブが設定するのは自分の Cookie だけで、広告や追跡のための Cookie はありません。\n' +
    '- tr_sess: サインインのセッション（スクリプトからは読めません）。\n' +
    '- tr_login、tr_next、tr_consent: Google でサインインしている間だけ、10 分間有効。\n' +
    '- tr_flash: フォームを送ったあとの短いお知らせ、60 秒間有効。\n' +
    '- tr_lang: 選んだ言語、1 年間有効。\n' +
    'ワールドのページは、いくつかの設定（言語、天気、閉じたガイドなど）をブラウザーの保存領域にも保存します。これらはハブに送られません。',
  'privacy.s10.title': 'お問い合わせ',
  'privacy.contactEmail': 'あなたのデータやこれらのページについての質問は、ハブの運営者までご連絡ください:',
  'privacy.contactIssues': 'あなたのデータやこれらのページについての質問は、プロジェクトの GitHub ページで issue を作成してください。メールアドレスなどの個人情報は書かないでください。データを削除したい場合は、プライバシーポリシー第 7 項のとおりご自身でアカウントを削除してください。',
  'terms.title': '利用規約',
  'terms.intro': 'AI Terrarium にサインインして利用すると、以下の規約に同意したことになります。この規約はプライバシーポリシーと一体です。',
  'terms.s1.title': 'ハブとは',
  'terms.s1.body': 'AI Terrarium はみんなの場所です。アカウントごとにピクセルの島があり、あなたのマシンで動く AI コーディングエージェントがその島のキャラクターとして現れ、サインインしている人どうしでお互いの島を見られます。ハブは無料で、運営者が自ら運営しています。',
  'terms.s2.title': 'アカウント',
  'terms.s2.body': '- メールアドレスが確認済みで、このハブが受け付ける Google アカウントでサインインします。1 つのアカウントに島は 1 つです。\n' +
    '- ハブが満員のときは、新しい人は待機リストに入ります。空きが出たら、その枠は 14 日間あなたのために確保されます。\n' +
    '- 1 つの IP アドレスから作れる新規アカウントは 1 日 5 つまでです。\n' +
    '- ペアリングしたマシンとそれが送るものには、あなたが責任を持ちます。承認するのは、自分がたった今作ったペアリングコードだけにしてください。1 つの島につなげるマシンは最大 5 台です。',
  'terms.s3.title': '島の名前と看板',
  'terms.s3.body': '- 名前は 3〜24 文字で、1 種類の文字体系の文字、数字、スペース、- . _ が使えます。\n' +
    '- 下品な言葉、侮辱、憎悪表現、ハブや管理者になりすます名前は使えません。看板やレイアウト内のすべての文字も同じルールに従います。\n' +
    '- 島の名前は 1 日 3 回まで変更できます。手放した名前は 7 日間保留され、ほかの人は使えません。',
  'terms.s4.title': '禁止事項',
  'terms.s4.body': '- 他人、ハブ、管理者になりすますこと。\n' +
    '- 名前、看板、報告を使って嫌がらせをしたり、憎悪を広めたり、性的な内容を載せたりすること。\n' +
    '- ハブに過負荷をかける、制限をすり抜ける、脆弱性を探る、自分のものではないデータにアクセスしようとすること。\n' +
    '- アカウントを大量に作ること。マシンのトークンを、そのマシン自身の状態を送る以外の目的に使うこと。',
  'terms.s5.title': 'モデレーション',
  'terms.s5.body': '- メンバーは島を報告できます。管理者は島を非表示にする、既定の名前に変える、削除する、アカウントを停止することができ、そうした操作はすべてログに記録されます。\n' +
    '- 管理者があなたの島を削除した場合、次に訪れたときに新しい既定の島が用意されます。停止されると、マシンは切断され、サインインできなくなります。停止はアカウントを削除しても残り、停止中のアカウントは自分で削除できません。',
  'terms.s6.title': 'あなたのマシン',
  'terms.s6.body': '- ハブはマシンから状態を受け取るだけです。マシン上でコマンドを実行したり、コードを読み込ませたり、設定を変えたりはしません。\n' +
    '- マシンのトークンは {device} 日間使われないと期限切れになり、マシンはいつでも取り消せます。',
  'terms.s7.title': '退会',
  'terms.s7.body': '- アカウントは「自分の島」からいつでも削除できます。同じ Google アカウントで再登録できるのは 7 日後です。\n' +
    '- {idle} 日間活動のない島とアカウントは削除されます（プライバシーポリシーを参照）。',
  'terms.s8.title': '無保証',
  'terms.s8.body': 'ハブは現状のまま提供され、いかなる保証もありません。遅くなる、止まる、リセットされる、閉鎖されることがあり、データが失われることもあります（コピーはプライバシーポリシーに書いた期間だけ保存されます）。法律で認められる範囲で、運営者はハブの利用から生じた損害について責任を負いません。',
  'terms.s9.title': '変更とお問い合わせ',
  'terms.s9.body': 'この規約は変更されることがあります。ページ上部の日付が最後に変更した日です。',
};

const ko = {
  'page.foot': '일하는 AI 코딩 에이전트 하나하나가 내 섬의 캐릭터가 됩니다',
  'page.justNow': '방금 전',
  'page.cancel': '취소',
  'page.language': '언어',
  'page.loading': 'AI Terrarium 불러오는 중…',
  'welcome.title': '환영합니다',
  'welcome.heading': '하나의 하늘, 여러 개의 섬',
  'welcome.text': 'AI 코딩 에이전트를 실행하는 컴퓨터마다 픽셀 사무실이 있는 작은 섬이 됩니다. 로그인하면 모두의 섬이 ' +
    '일하는 모습을 볼 수 있습니다. 허브는 걸러진 상태만 받습니다. 세션 이름, 폴더, 명령 내용은 받지 않습니다.',
  'welcome.signedOut': '로그아웃되었습니다. 언제든지 다시 로그인할 수 있습니다.',
  'welcome.signIn': 'Google로 로그인',

  'device.formTitle': '컴퓨터 연결',
  'device.formHint': 'AI 코딩 에이전트가 작업하는 컴퓨터에서 이 명령을 실행하세요. 커넥터가 그 컴퓨터에 연결 코드를 표시하면 아래에 입력하세요.',
  'device.codeLabel': '연결 코드',
  'device.next': '계속',
  'device.confirmTitle': '이 컴퓨터를 연결할까요?',
  'device.confirmDoc': '컴퓨터 승인',
  'device.nameLabel': '컴퓨터',
  'device.osLabel': '시스템',
  'device.connectorLabel': '커넥터',
  'device.fromLabel': '요청 위치',
  'device.codeShown': '컴퓨터에 표시된 코드',
  'device.agoNow': '방금 전 요청',
  'device.agoOne': '1분 전 요청',
  'device.ago': '{n}분 전 요청',
  'device.unknown': '알 수 없음',
  'device.warn': '내 컴퓨터에서 방금 connect --hub 명령을 실행했거나 로컬 앱에서 "월드 참여"를 눌렀고, 그 컴퓨터에 이 코드가 똑같이 표시될 때만 승인하세요.',
  'device.approve': '승인',
  'device.deny': '거부',
  'device.approved': '{name}이(가) 몇 초 안에 연결됩니다.',
  'device.toMe': '내 페이지로',
  'device.denied': '그 컴퓨터는 연결되지 않습니다.',
  'device.error.wrongCode': '코드가 틀렸거나 만료되었습니다.',
  'device.error.locked': '틀린 코드를 너무 많이 입력했습니다. 1시간 동안 코드를 입력할 수 없습니다.',
  'device.error.waitlist': '대기 명단에 있습니다. 자리가 나면 섬이 만들어지고 컴퓨터를 연결할 수 있습니다.',
  'device.limitTitle': '컴퓨터 수 한도에 도달했습니다',
  'device.limit': '내 섬에 이미 컴퓨터가 {n}대 있습니다. 먼저 내 페이지에서 한 대를 해제하세요.',
  'device.os.macos': 'Mac',
  'device.os.windows': 'Windows',
  'device.os.linux': 'Linux',
  'device.os.other': '기타',

  'me.title': '내 섬',
  'me.signOut': '로그아웃',
  'me.island': '내 섬',
  'me.islandName': '섬 이름',
  'me.color': '섬 색깔',
  'me.colorHint': '이 색은 모두에게 보여요. 섬 패널에 표시되고, 섬이 온라인일 때는 목록에서 섬 이름 옆 점에도 표시돼요.',
  'me.colorName.coral': '코랄',
  'me.colorName.orange': '주황',
  'me.colorName.yellow': '노랑',
  'me.colorName.green': '초록',
  'me.colorName.teal': '청록',
  'me.colorName.blue': '파랑',
  'me.colorName.violet': '보라',
  'me.colorName.pink': '분홍',
  'me.save': '저장',
  'me.renamesLeftOne': '오늘 이름을 1번 더 바꿀 수 있습니다',
  'me.renamesLeft': '오늘 이름을 {n}번 더 바꿀 수 있습니다',
  'me.renamesNone': '오늘은 이름을 더 바꿀 수 없습니다. {wait}부터 다시 바꿀 수 있습니다.',
  'me.privateTitle': '비공개',
  'me.privateOn': '내 섬은 비공개입니다. 다른 사람은 목록에서 섬을 볼 수 있지만 에이전트는 볼 수 없습니다.',
  'me.privateOff': '내 섬은 공개입니다. 로그인한 멤버는 에이전트를 볼 수 있습니다.',
  'me.makePrivate': '비공개로 전환',
  'me.makePublic': '공개로 전환',
  'me.hidden': '관리자가 내 섬을 목록에서 숨겼습니다.',
  'me.hiddenReason': '이유: {reason}',
  'me.removal': '내 섬은 오랫동안 활동이 없어 {date}에 삭제될 예정이었습니다. 이번 방문으로 섬이 유지됩니다.',
  'me.waitlist': '허브가 가득 찼습니다. 대기 명단 {n}번째입니다. 자리가 나면 섬이 만들어집니다.',
  'me.machines': '컴퓨터',
  'me.pairNew': '컴퓨터 연결',
  'me.noMachines': '아직 컴퓨터가 없습니다.',
  'me.noMachinesAgain': '지금 연결된 컴퓨터가 없어서, 다시 연결할 때까지 섬에 에이전트가 보이지 않습니다.',
  'me.noMachinesHow': '연결하려면 AI 코딩 에이전트를 쓰는 컴퓨터에서 이 명령을 실행한 뒤, 표시된 코드를 "컴퓨터 연결"에 입력하세요.',
  'me.devicesFull': '섬에 컴퓨터가 {n}대로 최대입니다. 새 컴퓨터를 연결하려면 한 대를 해제하세요.',
  'me.devicesLeftOne': '컴퓨터를 1대 더 연결할 수 있습니다.',
  'me.devicesLeft': '컴퓨터를 {n}대 더 연결할 수 있습니다.',
  'me.state.sending': '전송 중',
  'me.state.private': '비공개',
  'me.state.offline': '오프라인',
  'me.state.waiting': '첫 데이터를 기다리는 중',
  'me.state.connecting': '연결 대기 중',
  'me.pendingMeta': '승인됨: 컴퓨터가 연결되기를 기다리는 중입니다(보통 몇 초). 연결되면 이 페이지를 새로고침해 이름을 바꾸거나 해제할 수 있습니다. 연결되지 않으면 승인은 {wait} 만료됩니다.',
  'me.pairedAt': '연결',
  'me.lastSent': '마지막 전송',
  'me.neverSent': '전송 기록 없음',
  'me.rename': '이름 바꾸기',
  'me.renameOpen': '이름 바꾸기…',
  'me.revoke': '해제',
  'me.revokeTitle': '{name} 연결을 해제할까요?',
  'me.revokeWarn': '즉시 전송이 멈추고 그 에이전트들이 섬에서 사라집니다. 다시 쓰려면 처음부터 다시 연결해야 합니다.',
  'me.machineName': '컴퓨터 이름',
  'me.notices': '알림',
  'me.markRead': '모두 읽음으로 표시',
  'me.notice.device_added': '새 컴퓨터가 연결되었습니다: {name}. 본인이 아니라면 아래에서 해제하세요.',
  'me.notice.removal_soon': '방문하거나 컴퓨터가 전송하지 않으면 곧 섬이 삭제됩니다.',
  'me.notice.island_hidden': '관리자가 내 섬을 숨겼습니다.',
  'me.notice.island_unhidden': '내 섬이 다시 보입니다.',
  'me.notice.island_renamed': '관리자가 내 섬 이름을 {name}(으)로 바꿨습니다.',
  'me.notice.island_deleted': '관리자가 내 섬을 삭제했습니다. 새 섬이 준비되어 있습니다.',
  'me.notice.island_granted': '자리가 났습니다. 내 섬이 준비되었습니다.',
  'me.done.saved': '저장했습니다.',
  'me.done.privateOn': '섬을 비공개로 바꿨습니다. 이제 다른 사람에게 에이전트가 보이지 않습니다.',
  'me.done.privateOff': '섬을 다시 공개했습니다. 멤버들이 에이전트를 볼 수 있습니다.',
  'me.done.deviceRenamed': '컴퓨터 이름을 바꿨습니다.',
  'me.done.deviceRevoked': '컴퓨터 연결을 해제했습니다. 이제 전송할 수 없으며, 다시 쓰려면 다시 연결해야 합니다.',
  'me.toWorld': '월드로 돌아가기',
  'me.adminLink': '관리',
  'me.deleteLink': '내 계정 삭제',
  'me.deleteTitle': '계정을 삭제할까요?',
  'me.deleteDoc': '계정 삭제',
  'me.deleteWarn': '섬, 섬의 배치, 연결된 모든 컴퓨터가 삭제되고 로그아웃됩니다. 되돌릴 수 없으며, 이 Google ' +
    '계정은 7일 동안 다시 가입할 수 없습니다.',
  'me.deleteType': '확인하려면 섬 이름({name})을 입력하세요.',
  'me.deleteTypeNoIsland': '확인하려면 "delete"를 입력하세요.',
  'me.deleteButton': '내 계정 삭제',
  'me.back': '돌아가기',
  'me.leftTitle': '계정이 삭제되었습니다',
  'me.left': '섬과 컴퓨터가 삭제되었고 로그아웃되었습니다. 이 Google 계정은 {date} 이후에 다시 가입할 수 있습니다.',
  'me.toStart': '처음 화면으로',
  'me.error.name.too_short': '이름은 3자 이상이어야 합니다.',
  'me.error.name.too_long': '이름은 최대 24자입니다.',
  'me.error.name.bad_chars': '문자, 숫자, 한 칸 공백, - . _ 만 사용할 수 있습니다.',
  'me.error.name.banned_word': '사용할 수 없는 이름입니다.',
  'me.error.name.mixed_script': '한 가지 문자만 사용해 주세요. 이 이름에는 두 가지 문자가 섞여 있어요(예: 라틴 문자 사이의 키릴 문자).',
  'me.error.device.too_short': '컴퓨터 이름을 입력하세요.',
  'me.error.device.too_long': '컴퓨터 이름은 최대 32자입니다.',
  'me.error.device.bad_chars': '문자, 숫자, 한 칸 공백, - . _ 만 사용할 수 있습니다.',
  'me.error.name_taken': '다른 섬이 이미 그 이름을 쓰고 있습니다.',
  'me.error.name_held': '그 이름은 최근에 반납되어 7일 동안 보류 중입니다.',
  'me.error.rate_limited': '오늘 섬 이름을 이미 3번 바꿨습니다. {wait}({time})부터 다시 바꿀 수 있습니다.',
  'me.error.confirm_mismatch': '섬 이름이 맞지 않습니다. 아무것도 삭제되지 않았습니다.',
  'me.error.no_device': '그 컴퓨터는 내 섬에 없습니다.',
  'me.error.no_island': '아직 섬이 없습니다.',
  'me.error.invalid': '올바르지 않은 값입니다.',

  'admin.title': '관리',
  'admin.search': '검색',
  'admin.searchLabel': '섬 이름, 이메일 또는 ID',
  'admin.reports': '처리되지 않은 신고',
  'admin.noReports': '처리되지 않은 신고가 없습니다.',
  'admin.islands': '섬',
  'admin.users': '사용자',
  'admin.audit': '최근 작업',
  'admin.none': '찾은 항목이 없습니다.',
  'admin.resolve': '처리 완료',
  'admin.hide': '숨기기',
  'admin.unhide': '다시 보이기',
  'admin.rename': '이름 목록에서 새 이름',
  'admin.delete': '섬 삭제',
  'admin.ban': '차단',
  'admin.unban': '차단 해제',
  'admin.reasonLabel': '이유',
  'admin.visible': '보임',
  'admin.private': '비공개',
  'admin.hiddenFor': '숨김: {reason}',
  'admin.hiddenBanned': '숨김: 계정 차단됨',
  'admin.devicesOne': '컴퓨터 1대',
  'admin.devices': '컴퓨터 {n}대',
  'admin.waitlist': '대기 중',
  'admin.noIsland': '섬 없음',
  'admin.banned': '차단됨',
  'admin.admin': '관리자',
  'admin.created': '생성',
  'admin.seen': '마지막 방문',
  'admin.more': '더 보기',
  'admin.reason.name': '부적절한 섬 이름',
  'admin.reason.sign': '섬의 표지판이 부적절함',
  'admin.reason.abuse': '괴롭힘 또는 악용',
  'admin.reason.other': '기타 사유',
  'admin.done.hide': '섬을 숨겼습니다. 섬 주인에게 사유가 표시됩니다.',
  'admin.done.unhide': '섬을 다시 표시했습니다.',
  'admin.done.rename': '섬 이름을 {name}(으)로 바꿨습니다.',
  'admin.done.delete': '섬을 삭제했습니다. 주인은 다음 방문 때 새 섬을 받습니다.',
  'admin.done.ban': '계정을 차단했습니다. 로그인 세션과 컴퓨터 연결이 모두 끊겼습니다.',
  'admin.done.unban': '차단을 해제했습니다.',
  'admin.done.resolve': '신고를 처리 완료로 표시했습니다.',
  'admin.confirm.deleteTitle': '섬 {name}을(를) 삭제할까요?',
  'admin.confirm.delete': '주인: {email}. 레이아웃, 초안, 연결된 컴퓨터가 삭제되고 섬은 즉시 모두에게서 사라집니다. 주인은 계정을 유지하며 다음 방문 때 이름 풀의 이름으로 새 섬을 받습니다. 되돌릴 수 없습니다.',
  'admin.confirm.renameTitle': '{name}의 이름을 이름 풀에서 골라 바꿀까요?',
  'admin.confirm.rename': '주인: {email}. 섬은 이름 풀의 빈 이름 중 하나를 무작위로 받고 주인에게 알림이 갑니다. 이전 이름은 7일 동안 묶여 아무도 쓸 수 없습니다.',
  'admin.confirm.banTitle': '{email}을(를) 차단할까요?',
  'admin.confirm.ban': '모든 로그인 세션이 끝나고, 연결된 컴퓨터가 모두 해제되며, 섬은 숨겨집니다. 차단이 풀릴 때까지 다시 로그인할 수 없습니다. 사유는 작업 기록에 남습니다.',
  'admin.col.island': '섬',
  'admin.col.owner': '주인',
  'admin.col.state': '상태',
  'admin.col.actions': '작업',
  'admin.col.person': '사용자',
  'admin.col.flags': '표시',
  'admin.col.note': '메모',
  'admin.col.when': '시각',
  'admin.col.who': '실행자',
  'admin.col.action': '작업',
  'admin.col.target': '대상',
  'admin.col.detail': '상세',
  'admin.col.ip': 'IP',
  'admin.system': '허브(자동)',
  'admin.action.island_hidden': '섬 숨김',
  'admin.action.island_unhidden': '섬 다시 표시',
  'admin.action.island_renamed': '섬 이름 변경',
  'admin.action.island_removed': '섬 삭제',
  'admin.action.island_private': '섬 공개 설정 변경',
  'admin.action.account_removed': '계정 삭제',
  'admin.action.user_banned': '계정 차단',
  'admin.action.user_unbanned': '차단 해제',
  'admin.action.report_resolved': '신고 처리',
  'admin.action.device_approved': '컴퓨터 승인',
  'admin.action.device_denied': '컴퓨터 거부',
  'admin.action.device_paired': '컴퓨터 연결',
  'admin.action.device_revoked': '컴퓨터 연결 해제',
  'admin.detail.by_hide': '섬 숨김으로 처리됨',
  'admin.detail.by_delete': '섬 삭제로 처리됨',
  'admin.detail.by_ban': '주인 차단으로 처리됨',
  'admin.detail.private_on': '비공개로 전환',
  'admin.detail.private_off': '공개로 전환',
  'admin.forbiddenTitle': '관리자 전용',
  'admin.forbidden': '이 페이지는 허브 관리자만 볼 수 있습니다.',
  'admin.error.invalid': '올바르지 않은 값입니다 (이유는 1~200자여야 합니다).',
  'admin.error.reason': '사유를 1~200자로 입력하세요. 계정은 아직 차단되지 않았습니다.',
  'admin.error.not_found': '찾을 수 없습니다.',
  'admin.error.admin_target': '관리자는 다른 관리자를 차단, 숨기기, 삭제할 수 없습니다.',
  'admin.error.not_banned': '그 계정은 차단되지 않았습니다.',
  'admin.error.no_free_name': '이름 목록에 남은 이름이 없습니다.',

  'auth.bannedTitle': '차단된 계정',
  'auth.banned': '이 계정은 이 허브에서 차단되었습니다.',
  'auth.deletedTitle': '최근에 삭제된 계정',
  'auth.deleted': '이 계정은 삭제되었습니다. {date} 이후에 다시 가입할 수 있습니다.',
  'auth.signupTitle': '새 계정이 너무 많습니다',
  'auth.signup': '오늘 이 네트워크에서 새 계정이 너무 많이 만들어졌습니다. 내일 다시 시도하세요.',

  'error.title.notFound': '찾을 수 없음',
  'error.title.slowDown': '조금 천천히 해 주세요',
  'error.title.noEntry': '들어갈 수 없습니다',
  'error.title.hubDown': '허브에 문제가 생겼습니다',
  'error.title.wrong': '무언가 잘못되었습니다',
  'error.msg.not_allowed': '이 계정은 허브에 로그인할 수 없습니다.',
  'error.msg.login_expired': '로그인이 만료되었습니다. 다시 로그인해 보세요.',
  'error.msg.other_browser': '로그인은 같은 브라우저에서 시작하고 끝내야 합니다. 처음부터 다시 시도하세요.',
  'error.msg.sign_in_failed': 'Google이 이 로그인을 확인하지 못했습니다. 다시 시도하세요.',
  'error.msg.no_google': '허브가 Google에 연결하지 못했습니다. 몇 분 후에 다시 시도하세요.',
  'error.msg.too_many': '조금 빠르게 진행하고 있습니다. 잠시 기다린 후 다시 시도하세요.',
  'error.msg.not_signed_in': '로그인하지 않았습니다.',
  'error.msg.forbidden': '세션이 바뀌었습니다. 페이지를 새로 고친 후 다시 시도하세요.',
  'error.msg.not_found': '그런 페이지는 없습니다.',
  'error.later': '몇 분 후에 다시 시도하세요.',
  'error.restart': '처음부터 다시 시도하세요.',
  'error.signInAgain': '다시 로그인',
  'error.toWorld': '월드로 돌아가기',

  // /privacy and /terms (FR-L2, launch plan Task 1). Source: docs/policy/*-vi.md.
  'page.privacy': '개인정보',
  'page.terms': '이용약관',
  'page.links': '이 허브 정보',
  'page.updated': '최종 업데이트: {date}',
  'page.translation': '이 문서는 번역본입니다. 베트남어 원문과 다를 경우 베트남어판이 우선합니다.',
  'privacy.title': '개인정보 처리방침',
  'privacy.intro': 'AI Terrarium은 누구나 픽셀 섬을 하나씩 갖고, 각자의 컴퓨터에서 일하는 AI 코딩 에이전트가 그 섬의 캐릭터로 나타나는 허브입니다. 이 페이지는 허브가 무엇을 받고, 무엇을 보관하며, 누가 무엇을 볼 수 있고, 얼마나 오래 보관하는지 설명합니다. 여기 적힌 내용은 모두 허브의 코드가 실제로 하는 일입니다.',
  'privacy.s1.title': '허브가 보관하는 것',
  'privacy.s1.body': '허브는 데이터베이스에 계정마다 다음을 보관합니다.\n' +
    '- Google 계정: 계정 ID와 이메일 주소. Google 이름이나 사진은 보관하지 않습니다.\n' +
    '- 계정마다 무작위로 만든 비밀 값(암호화됨). 프로젝트 별칭을 만드는 데 씁니다(4항).\n' +
    '- 내 섬: 이름, 색, 직접 만든 레이아웃(이전 버전과 편집 중인 초안 포함), 비공개 여부, 오늘 이름을 바꾼 횟수.\n' +
    '- 연결한 컴퓨터: 각각의 이름(허브가 붙이며 바꿀 수 있음), 운영체제, 커넥터 버전, 본 적 있는 에이전트 종류(예: claude, codex), 연결한 시각과 마지막으로 보낸 시각. 컴퓨터의 토큰은 해시로만 보관합니다.\n' +
    '- 연결 코드가 유효한 10분 동안: 연결을 요청한 컴퓨터의 운영체제, 커넥터 버전, IP 주소. 승인 페이지에 보여 주기 위해서입니다(커넥터는 컴퓨터 이름을 보내지 않습니다).\n' +
    '- 로그인 세션: 쿠키의 해시와 만든 시각, 마지막으로 쓴 시각만.\n' +
    '- 계정을 만들 때의 IP 주소(IPv6는 /64 블록 전체). 한 곳에서 하루에 만들 수 있는 새 계정 수를 제한하기 위해서입니다.\n' +
    '- 내가 섬에 대해 보낸 신고(이유와 메모), 나에게 온 알림, 허브가 가득 찼을 때의 대기 순번.\n' +
    '- 관리 기록: 관리자의 작업과 민감한 작업(컴퓨터 연결과 해제, 비공개 켜기·끄기, 섬이나 계정 삭제, 정지)을 언제, 누가, 무엇에 했는지와 IP 주소와 함께 기록합니다.\n' +
    '에이전트 상태(생각 중, 도구 사용 중, 기다리는 중…)와 프로젝트 별칭은 컴퓨터가 보내는 동안 허브의 메모리에만 있고, 데이터베이스에는 절대 기록되지 않습니다.',
  'privacy.restricted': '이 허브는 일부 Google Workspace 도메인만 받기 때문에, 계정이 그 도메인에 속해 있는지 매시간 확인하려고 Google 새로고침 토큰도 암호화해 보관합니다. 계정이 삭제되거나 정지되면 허브는 토큰을 Google에 돌려줍니다.',
  'privacy.s2.title': '내 컴퓨터에서 나가는 것',
  'privacy.s2.body': '내 컴퓨터의 커넥터는 정해진 항목으로만 만든 상태 패킷(패킷 v1)만 허브에 보냅니다.\n' +
    '- 에이전트마다(최대 32개): 에이전트 세션에서 만든 16자 해시, 하위 에이전트라면 상위 에이전트의 해시, 상태(시작 중, 생각 중, 도구 사용 중, 대화 중, 내 응답 대기, 쉬는 중, 완료, 오류), 도구 종류(읽기, 편집, 셸, 검색, 웹, MCP, 하위 에이전트, 기타), 기다리는 이유(권한, 질문, 입력), 프로젝트 별칭.\n' +
    '- 실행 중인 에이전트 종류(claude, codex, opencode, gemini, antigravity), 패킷 번호, 커넥터 버전, 커넥터를 시작할 때마다 바뀌는 무작위 값.\n' +
    '- 컴퓨터를 연결할 때: 운영체제와 커넥터 버전. 커넥터는 호스트 이름이나 컴퓨터 이름을 보내지 않으며, 이름은 허브가 붙이고(예: "Mac 1") 나중에 바꿀 수 있습니다.\n' +
    '그 밖의 항목은 모두 무시됩니다. 여느 웹사이트와 마찬가지로, 컴퓨터가 접속할 때 허브와 Cloudflare는 그 IP 주소를 봅니다.',
  'privacy.s3.title': '내 컴퓨터를 절대 떠나지 않는 것',
  'privacy.s3.body': '내 프롬프트, 에이전트의 답변, 도구의 입력과 결과, 파일 이름과 경로, 프로젝트와 저장소 이름, 모델 이름, 세션 ID, 호스트 이름, 컴퓨터에 있는 이메일은 허브로 보내지지 않습니다.',
  'privacy.s4.title': '프로젝트 별칭과 그 한계',
  'privacy.s4.body': '같은 프로젝트의 에이전트가 섬의 같은 구역에 모이도록, 커넥터는 저장소 이름(git origin 주소, 없으면 폴더 이름)을 계정의 비밀 값으로 HMAC-SHA256 처리해 앞의 16자만 보냅니다. 다른 사람에게는 구역의 글자(A, B, C…)만 보이고 별칭은 보이지 않습니다.\n' +
    '한계: 그 비밀 값은 허브가 만들어 보관하고(허브의 키로 암호화), 컴퓨터를 연결할 때 커넥터에 건넵니다. 따라서 허브 서버를 장악해 메모리 속 별칭을 보고 허브의 키로 비밀 값을 풀 수 있는 사람은, 공개 저장소 이름을 해시해 보며 내가 어떤 프로젝트를 하는지 짐작할 수 있습니다. 비공개이거나 흔하지 않은 이름은 훨씬 짐작하기 어렵습니다. 완전한 비밀이 필요하면 Local 모드를 쓰세요. 그러면 아무것도 보내지 않습니다.',
  'privacy.s5.title': '누가 무엇을 보나',
  'privacy.s5.body': '- 허브에 로그인한 모든 사람: 섬 이름, 레이아웃(표지판의 글자 포함), 온라인 여부, 바쁜 에이전트 수, 그리고 에이전트마다 상태, 도구 종류, 상위 에이전트, 구역 글자. 섬이 비공개인 동안에는 비공개라는 것만 보이고 에이전트는 보이지 않습니다.\n' +
    '- 나만: 내 이메일, 내 컴퓨터와 그 정보, 레이아웃 초안, 알림.\n' +
    '- 허브 관리자(허브 설정에 있는 이메일의 사람): 모든 사람의 이메일과 섬, 컴퓨터 수, 메모가 달린 신고, IP 주소가 담긴 관리 기록. 관리자도 누구의 프롬프트나 프로젝트를 볼 수 없습니다. 허브에 그런 정보가 없기 때문입니다.\n' +
    '- 신고된 섬의 주인에게는 누가 신고했는지 알려 주지 않습니다.\n' +
    '허브 페이지에는 광고도, 분석 도구나 추적기도 없습니다.',
  'privacy.s6.title': '보관 기간',
  'privacy.s6.body': '- {signin}\n' +
    '- {device}일 동안 아무것도 보내지 않은 컴퓨터는 연결이 해제되고, 해제된 컴퓨터는 30일 뒤 완전히 삭제됩니다.\n' +
    '- 어떤 컴퓨터도 보내지 않고 주인도 허브에 오지 않은 채 {idle}일이 지난 섬은 계정(이메일 포함)과 함께 삭제됩니다. 한 번도 연결하지 않았고 아무것도 짓지 않은 섬은 방문 없이 14일이 지나면 삭제됩니다. 7일 전에 내 페이지에서 알려 드립니다.\n' +
    '- 계정을 만들 때의 IP 주소: 30일. 관리 기록: 180일, 그 안의 IP 주소: 30일.\n' +
    '- 처리된 신고: 180일. 읽은 알림: 30일. 섬이 버린 이름은 사칭을 막기 위해 7일 동안 묶어 둡니다.\n' +
    '- 데이터베이스 사본: 가장 최근 사본 48개를 보관하고, 새 사본을 만들 때마다 그보다 오래된 사본은 삭제합니다(사본은 매시간, 그리고 바로 뒤에 나오는 작업 뒤에 만들어지므로 보통 이틀 정도 분량입니다). 허브를 업데이트하기 전에 뜨는 사본은 최대 30일, 이 사본들을 담은 서버의 야간 백업은 14일 보관합니다. 계정 삭제, 섬 삭제, 컴퓨터 연결 해제, 정지가 있으면 1분 안에 허브가 새 사본을 요청합니다.\n' +
    '- 허브의 요청 기록: 줄마다 시각, 메서드, 경로(쿼리는 절대 넣지 않음), 결과 코드, 처리 시간, 그리고 IP 주소로 만든 12자 태그가 들어갑니다. 태그의 키는 허브가 시작할 때마다 새로 만들고 메모리에만 두므로 주소를 되읽을 수 없습니다. 기록은 크기에 따라 순환합니다(10MB 파일 3개).',
  'privacy.s6.session': '로그인 세션은 {session}일 동안 쓰지 않으면 끝나며, 로그인한 때로부터 최대 180일까지만 유지됩니다.',
  'privacy.s6.sessionRestricted': '로그인 세션은 로그인한 때로부터 7일 뒤에 끝납니다(Google이 새로고침 토큰을 주지 않았다면 24시간 뒤).',
  'privacy.s7.title': '계정 삭제와 비공개 전환',
  'privacy.s7.body': '- 계정을 삭제하려면 "내 섬"을 열고 "내 계정 삭제"를 고른 뒤 섬 이름을 입력해 확인합니다. 섬, 레이아웃, 컴퓨터, 토큰, 세션, 알림, 내가 보낸 신고, 이메일이 데이터베이스에서 즉시 삭제됩니다. 그 뒤 7일 동안 그 Google 계정으로는 다시 가입할 수 없으며, 그동안 허브는 이메일이 아닌 Google ID의 해시만 가지고 있습니다. 관리 기록에는 나에 관한 줄(계정 번호만, 이메일 없음)이 180일 기한까지 남고, 예전 데이터베이스 사본은 6항에 적힌 대로 만료됩니다.\n' +
    '- 비공개로 하려면 "내 섬"에서 "비공개로 전환"을 고르거나 컴퓨터에서 terrarium private on을 실행합니다. 허브는 컴퓨터가 온라인인지 알기 위해 패킷을 계속 받지만 에이전트는 모두 버리므로, 아무도 내 에이전트를 볼 수 없습니다.\n' +
    '- 컴퓨터 한 대를 끊으려면 "내 섬"에서 그 컴퓨터 옆의 "해제"를 고르거나, 그 컴퓨터에서 terrarium disconnect를 실행합니다.',
  'privacy.s8.title': '제3자',
  'privacy.s8.body': '- Google(로그인): 허브는 Google에서 계정 ID, 이메일, 이메일 확인 여부를 읽습니다. Google은 이름도 보내지만 허브는 저장하지 않습니다.\n' +
    '- Google Fonts: 페이지 글꼴을 Google 서버에서 불러오므로, 페이지를 열면 브라우저가 Google에 접속합니다.\n' +
    '- Cloudflare: 허브로 가는 모든 연결은 Cloudflare를 거칩니다(전송 암호화, 공격 방어). 그래서 Cloudflare는 내 IP 주소와 내가 연 주소를 봅니다.\n' +
    '- Open-Meteo: 실제 날씨를 켜고 도시 이름을 입력했을 때만 브라우저가 open-meteo.com에 직접 묻습니다. 허브는 도시 이름을 보지 않습니다.',
  'privacy.google': '허브는 Google에 로그인 범위 openid, email, profile만 요청하며, 그 밖의 Google 데이터(Gmail, 드라이브, 연락처, 캘린더 등)는 읽지 않습니다. Google에서 받은 정보는 로그인과 이 허브가 계정을 받아들이는지 판단하는 데에만 쓰이며, 판매하지 않고 광고에 쓰지 않으며 AI 모델 학습에도 쓰지 않습니다. AI Terrarium이 Google API에서 받은 정보를 사용하고 전송하는 방식은 Limited Use(제한적 사용) 요구 사항을 포함하여 Google API Services User Data Policy를 준수합니다. 허브의 Google 계정 접근 권한은 myaccount.google.com/permissions에서 언제든지 해제할 수 있습니다.',
  'privacy.s9.title': '쿠키와 브라우저 저장소',
  'privacy.s9.body': '허브는 자기 쿠키만 설정하며, 광고나 추적용 쿠키는 없습니다.\n' +
    '- tr_sess: 로그인 세션(스크립트로 읽을 수 없음).\n' +
    '- tr_login, tr_next, tr_consent: Google로 로그인하는 동안만 쓰이며 10분간 유효.\n' +
    '- tr_flash: 양식을 보낸 뒤의 짧은 알림, 60초간 유효.\n' +
    '- tr_lang: 고른 언어, 1년간 유효.\n' +
    '월드 페이지는 몇 가지 설정(언어, 날씨, 닫은 안내 등)을 브라우저 저장소에도 둡니다. 이것들은 허브로 보내지지 않습니다.',
  'privacy.s10.title': '문의',
  'privacy.contactEmail': '내 데이터나 이 페이지들에 대한 질문은 허브 운영자에게 보내 주세요:',
  'privacy.contactIssues': '내 데이터나 이 페이지들에 대한 질문은 프로젝트의 GitHub 페이지에 issue를 열어 주세요. 이메일이나 다른 개인정보는 적지 마세요. 데이터를 지우려면 개인정보 처리방침 7항대로 직접 계정을 삭제하세요.',
  'terms.title': '이용약관',
  'terms.intro': 'AI Terrarium에 로그인해 이용하면 아래 약관에 동의하는 것입니다. 이 약관은 개인정보 처리방침과 함께 적용됩니다.',
  'terms.s1.title': '허브란',
  'terms.s1.body': 'AI Terrarium은 함께 쓰는 공간입니다. 계정마다 픽셀 섬이 있고, 내 컴퓨터에서 일하는 AI 코딩 에이전트가 그 섬의 캐릭터로 나타나며, 로그인한 사람들은 서로의 섬을 볼 수 있습니다. 허브는 무료이며 운영자가 직접 운영합니다.',
  'terms.s2.title': '계정',
  'terms.s2.body': '- 이메일이 확인되었고 이 허브가 받아 주는 Google 계정으로 로그인합니다. 계정 하나에 섬은 하나입니다.\n' +
    '- 허브가 가득 차면 새 사람은 대기 명단에 들어가고, 자리가 나면 그 자리를 14일 동안 맡아 둡니다.\n' +
    '- IP 주소 하나로 하루에 만들 수 있는 새 계정은 최대 5개입니다.\n' +
    '- 연결한 컴퓨터와 그것이 보내는 것은 내 책임입니다. 내가 방금 만든 연결 코드만 승인하세요. 섬 하나에는 컴퓨터를 최대 5대까지 연결할 수 있습니다.',
  'terms.s3.title': '섬 이름과 표지판',
  'terms.s3.body': '- 이름은 3~24자이며, 한 가지 문자 체계의 글자, 숫자, 공백, - . _ 를 쓸 수 있습니다.\n' +
    '- 욕설, 모욕, 혐오 표현, 허브나 관리자를 사칭하는 이름은 쓸 수 없습니다. 표지판과 레이아웃의 모든 글자도 같은 규칙을 따릅니다.\n' +
    '- 섬 이름은 하루에 3번까지 바꿀 수 있습니다. 버린 이름은 7일 동안 묶여 다른 사람이 가져갈 수 없습니다.',
  'terms.s4.title': '금지 행위',
  'terms.s4.body': '- 다른 사람, 허브, 관리자를 사칭하는 것.\n' +
    '- 이름, 표지판, 신고로 괴롭히거나 혐오를 퍼뜨리거나 성적인 내용을 올리는 것.\n' +
    '- 허브에 과부하를 주거나, 제한을 피해 가거나, 취약점을 찾거나, 내 것이 아닌 데이터에 접근하려는 것.\n' +
    '- 계정을 대량으로 만드는 것, 컴퓨터의 토큰을 그 컴퓨터의 상태를 보내는 일 말고 다른 데 쓰는 것.',
  'terms.s5.title': '운영 관리',
  'terms.s5.body': '- 회원은 섬을 신고할 수 있습니다. 관리자는 섬을 숨기고, 기본 이름으로 바꾸고, 삭제하고, 계정을 정지할 수 있으며, 이런 작업은 모두 기록됩니다.\n' +
    '- 관리자가 내 섬을 삭제하면 다음에 방문할 때 새 기본 섬을 받습니다. 정지되면 컴퓨터 연결이 끊기고 로그인할 수 없습니다. 정지는 계정을 삭제해도 남으며, 정지된 계정은 스스로 삭제할 수 없습니다.',
  'terms.s6.title': '내 컴퓨터',
  'terms.s6.body': '- 허브는 내 컴퓨터에서 상태를 받기만 합니다. 컴퓨터에서 명령을 실행하거나, 코드를 내려받게 하거나, 설정을 바꾸지 않습니다.\n' +
    '- 컴퓨터 토큰은 {device}일 동안 쓰지 않으면 만료되며, 언제든 컴퓨터 연결을 해제할 수 있습니다.',
  'terms.s7.title': '탈퇴',
  'terms.s7.body': '- "내 섬"에서 언제든 계정을 삭제할 수 있습니다. 같은 Google 계정으로는 7일 뒤에 다시 가입할 수 있습니다.\n' +
    '- {idle}일 동안 활동이 없는 섬과 계정은 삭제됩니다(개인정보 처리방침 참고).',
  'terms.s8.title': '보증 없음',
  'terms.s8.body': '허브는 있는 그대로 제공되며 어떤 보증도 없습니다. 느려지거나, 멈추거나, 초기화되거나, 문을 닫을 수 있고 데이터가 사라질 수도 있습니다(사본은 개인정보 처리방침에 적힌 기간만 보관합니다). 법이 허용하는 범위에서 운영자는 허브 이용으로 생긴 손해에 책임을 지지 않습니다.',
  'terms.s9.title': '변경과 문의',
  'terms.s9.body': '이 약관은 바뀔 수 있으며, 페이지 맨 위의 날짜가 마지막으로 바뀐 날입니다.',
};

const zh = {
  'page.foot': '每个正在工作的 AI 编程智能体都是你岛上的一个角色',
  'page.justNow': '刚刚',
  'page.cancel': '取消',
  'page.language': '语言',
  'page.loading': '正在加载 AI Terrarium…',
  'welcome.title': '欢迎',
  'welcome.heading': '同一片天空，许多座岛屿',
  'welcome.text': '每台运行 AI 编程智能体的电脑都是一座有像素办公室的小岛。登录后可以看到大家的岛屿正在工作。' +
    'Hub 只接收过滤后的状态：没有会话名称，没有文件夹，没有命令内容。',
  'welcome.signedOut': '你已退出登录。随时可以重新登录。',
  'welcome.signIn': '使用 Google 登录',

  'device.formTitle': '配对电脑',
  'device.formHint': '在运行 AI 编程 agent 的电脑上执行这条命令。连接器会在那台电脑上显示配对代码，把它输入到下方。',
  'device.codeLabel': '配对代码',
  'device.next': '继续',
  'device.confirmTitle': '让这台电脑加入吗？',
  'device.confirmDoc': '批准电脑',
  'device.nameLabel': '电脑',
  'device.osLabel': '系统',
  'device.connectorLabel': '连接器',
  'device.fromLabel': '请求来源',
  'device.codeShown': '电脑上显示的代码',
  'device.agoNow': '刚刚发起',
  'device.agoOne': '1 分钟前发起',
  'device.ago': '{n} 分钟前发起',
  'device.unknown': '未知',
  'device.warn': '只有在你刚刚在自己的电脑上运行 connect --hub 命令（或在本地应用中点击“加入世界”），并且电脑上显示的正是这个代码时，才批准。',
  'device.approve': '批准',
  'device.deny': '拒绝',
  'device.approved': '{name} 将在几秒内连接。',
  'device.toMe': '前往我的页面',
  'device.denied': '那台电脑不会被连接。',
  'device.error.wrongCode': '代码错误或已过期。',
  'device.error.locked': '错误代码太多。代码输入已被锁定一小时。',
  'device.error.waitlist': '你在等候名单中：有空位时会为你创建岛屿，之后就可以配对电脑。',
  'device.limitTitle': '电脑数量已达上限',
  'device.limit': '你的岛上已经有 {n} 台电脑。请先在你的页面上撤销一台。',
  'device.os.macos': 'Mac',
  'device.os.windows': 'Windows',
  'device.os.linux': 'Linux',
  'device.os.other': '其他',

  'me.title': '我的岛',
  'me.signOut': '退出登录',
  'me.island': '你的岛',
  'me.islandName': '岛名',
  'me.color': '岛的颜色',
  'me.colorHint': '所有人都能看到这个颜色：显示在你的岛屿面板上；岛屿在线时，也显示在列表中岛名旁的圆点上。',
  'me.colorName.coral': '珊瑚色',
  'me.colorName.orange': '橙色',
  'me.colorName.yellow': '黄色',
  'me.colorName.green': '绿色',
  'me.colorName.teal': '青色',
  'me.colorName.blue': '蓝色',
  'me.colorName.violet': '紫色',
  'me.colorName.pink': '粉色',
  'me.save': '保存',
  'me.renamesLeftOne': '今天还能改名 1 次',
  'me.renamesLeft': '今天还能改名 {n} 次',
  'me.renamesNone': '今天的改名次数已用完。{wait}可以再改。',
  'me.privateTitle': '私密',
  'me.privateOn': '你的岛是私密的：别人能在列表中看到岛，但看不到上面的智能体。',
  'me.privateOff': '你的岛是公开的：已登录的成员可以看到上面的智能体。',
  'me.makePrivate': '设为私密',
  'me.makePublic': '设为公开',
  'me.hidden': '管理员已将你的岛从列表中隐藏。',
  'me.hiddenReason': '原因：{reason}',
  'me.removal': '你的岛很久没有活动，原定于 {date} 移除。这次访问让它保留了下来。',
  'me.waitlist': 'Hub 已满。你在等候名单第 {n} 位；有空位时会为你创建岛屿。',
  'me.machines': '电脑',
  'me.pairNew': '配对电脑',
  'me.noMachines': '还没有电脑。',
  'me.noMachinesAgain': '现在没有已配对的电脑，所以在你重新配对之前，岛上不会出现 agent。',
  'me.noMachinesHow': '要配对，请在运行 AI 编程 agent 的电脑上执行这条命令，然后在“配对电脑”中输入它显示的代码：',
  'me.devicesFull': '你的岛已有 {n} 台电脑，已达上限。要配对新电脑，请先撤销一台。',
  'me.devicesLeftOne': '还可以再配对 1 台电脑。',
  'me.devicesLeft': '还可以再配对 {n} 台电脑。',
  'me.state.sending': '发送中',
  'me.state.private': '私密',
  'me.state.offline': '离线',
  'me.state.waiting': '等待首次数据',
  'me.state.connecting': '等待连接',
  'me.pendingMeta': '已批准：正在等待这台电脑连接，通常只需几秒。连接后刷新此页面，即可改名或撤销。如果一直没有连接，批准将在{wait}失效。',
  'me.pairedAt': '配对于',
  'me.lastSent': '最后发送',
  'me.neverSent': '从未发送',
  'me.rename': '改名',
  'me.renameOpen': '改名…',
  'me.revoke': '撤销',
  'me.revokeTitle': '撤销 {name}？',
  'me.revokeWarn': '它会立即停止发送，它的 agent 也会离开你的岛。要再次使用，需要重新配对。',
  'me.machineName': '电脑名称',
  'me.notices': '通知',
  'me.markRead': '全部标为已读',
  'me.notice.device_added': '新电脑已配对：{name}。如果不是你，请在下方撤销。',
  'me.notice.removal_soon': '如果你不来访问，也没有电脑发送数据，你的岛很快会被移除。',
  'me.notice.island_hidden': '管理员隐藏了你的岛。',
  'me.notice.island_unhidden': '你的岛重新可见了。',
  'me.notice.island_renamed': '管理员将你的岛改名为 {name}。',
  'me.notice.island_deleted': '管理员移除了你的岛；你已经有了一座新岛。',
  'me.notice.island_granted': '有空位了：你的岛已准备好。',
  'me.done.saved': '已保存。',
  'me.done.privateOn': '你的岛屿已设为私密：其他人看不到上面的 agent 了。',
  'me.done.privateOff': '你的岛屿已重新公开：成员可以看到上面的 agent。',
  'me.done.deviceRenamed': '已重命名电脑。',
  'me.done.deviceRevoked': '已撤销这台电脑。它不能再发送；要再次使用，需要重新配对。',
  'me.toWorld': '返回世界',
  'me.adminLink': '管理',
  'me.deleteLink': '删除我的账户',
  'me.deleteTitle': '删除你的账户？',
  'me.deleteDoc': '删除账户',
  'me.deleteWarn': '你的岛、岛的布局和所有已配对的电脑都会被删除，你也会被退出登录。此操作无法撤销，' +
    '并且这个 Google 账户 7 天内无法重新注册。',
  'me.deleteType': '输入你的岛名（{name}）以确认。',
  'me.deleteTypeNoIsland': '输入 "delete" 以确认。',
  'me.deleteButton': '删除我的账户',
  'me.back': '返回',
  'me.leftTitle': '账户已删除',
  'me.left': '你的岛和电脑都已删除，你也已退出登录。此 Google 账户在 {date} 之后才能重新注册。',
  'me.toStart': '返回首页',
  'me.error.name.too_short': '名称至少需要 3 个字符。',
  'me.error.name.too_long': '名称最多 24 个字符。',
  'me.error.name.bad_chars': '只能使用字母、数字、单个空格和 - . _',
  'me.error.name.banned_word': '这个名称不允许使用。',
  'me.error.name.mixed_script': '请只用一种文字：这个名称混用了两种（例如拉丁字母中夹着一个西里尔字母）。',
  'me.error.device.too_short': '请给电脑起个名字。',
  'me.error.device.too_long': '电脑名称最多 32 个字符。',
  'me.error.device.bad_chars': '只能使用字母、数字、单个空格和 - . _',
  'me.error.name_taken': '已有别的岛使用这个名称。',
  'me.error.name_held': '这个名称刚被放弃，会保留 7 天。',
  'me.error.rate_limited': '你今天已经给岛改名 3 次了。{wait}（{time}）可以再改。',
  'me.error.confirm_mismatch': '这不是你的岛名。没有删除任何内容。',
  'me.error.no_device': '那台电脑不在你的岛上。',
  'me.error.no_island': '你还没有岛。',
  'me.error.invalid': '这个值无效。',

  'admin.title': '管理',
  'admin.search': '搜索',
  'admin.searchLabel': '岛名、邮箱或 ID',
  'admin.reports': '待处理的举报',
  'admin.noReports': '没有待处理的举报。',
  'admin.islands': '岛屿',
  'admin.users': '用户',
  'admin.audit': '最近的操作',
  'admin.none': '没有找到。',
  'admin.resolve': '标为已处理',
  'admin.hide': '隐藏',
  'admin.unhide': '重新显示',
  'admin.rename': '从名称库改名',
  'admin.delete': '删除岛屿',
  'admin.ban': '封禁',
  'admin.unban': '解除封禁',
  'admin.reasonLabel': '原因',
  'admin.visible': '可见',
  'admin.private': '私密',
  'admin.hiddenFor': '已隐藏：{reason}',
  'admin.hiddenBanned': '已隐藏：账号已封禁',
  'admin.devicesOne': '1 台电脑',
  'admin.devices': '{n} 台电脑',
  'admin.waitlist': '等候中',
  'admin.noIsland': '没有岛',
  'admin.banned': '已封禁',
  'admin.admin': '管理员',
  'admin.created': '创建于',
  'admin.seen': '最后访问',
  'admin.more': '更多',
  'admin.reason.name': '岛名不当',
  'admin.reason.sign': '岛上的标牌不当',
  'admin.reason.abuse': '骚扰或滥用',
  'admin.reason.other': '其他原因',
  'admin.done.hide': '已隐藏该岛屿。岛主会看到原因。',
  'admin.done.unhide': '已重新显示该岛屿。',
  'admin.done.rename': '已将岛屿改名为 {name}。',
  'admin.done.delete': '已删除该岛屿。岛主下次访问时会得到一座新岛。',
  'admin.done.ban': '已封禁该账号：其登录会话和电脑都已断开。',
  'admin.done.unban': '已解除封禁。',
  'admin.done.resolve': '已将该举报标记为已处理。',
  'admin.confirm.deleteTitle': '删除岛屿 {name}？',
  'admin.confirm.delete': '岛主：{email}。它的布局、草稿和已配对的电脑都会被删除，所有人立即看不到它。岛主保留账户，下次访问时会得到一座使用名称库名字的新岛。此操作无法撤销。',
  'admin.confirm.renameTitle': '将 {name} 改为名称库中的名字？',
  'admin.confirm.rename': '岛主：{email}。岛屿会随机获得名称库中的一个空闲名字，岛主会收到通知。旧名字保留 7 天，期间任何人都不能使用。',
  'admin.confirm.banTitle': '封禁 {email}？',
  'admin.confirm.ban': '其登录会话全部结束，所有已配对的电脑都会被撤销，岛屿会被隐藏。在解除封禁之前无法再次登录。原因会记入操作日志。',
  'admin.col.island': '岛屿',
  'admin.col.owner': '岛主',
  'admin.col.state': '状态',
  'admin.col.actions': '操作',
  'admin.col.person': '用户',
  'admin.col.flags': '标记',
  'admin.col.note': '备注',
  'admin.col.when': '时间',
  'admin.col.who': '操作人',
  'admin.col.action': '操作',
  'admin.col.target': '对象',
  'admin.col.detail': '详情',
  'admin.col.ip': 'IP',
  'admin.system': 'hub（自动）',
  'admin.action.island_hidden': '隐藏岛屿',
  'admin.action.island_unhidden': '重新显示岛屿',
  'admin.action.island_renamed': '岛屿改名',
  'admin.action.island_removed': '移除岛屿',
  'admin.action.island_private': '更改岛屿私密设置',
  'admin.action.account_removed': '删除账户',
  'admin.action.user_banned': '封禁账户',
  'admin.action.user_unbanned': '解除封禁',
  'admin.action.report_resolved': '处理举报',
  'admin.action.device_approved': '批准电脑',
  'admin.action.device_denied': '拒绝电脑',
  'admin.action.device_paired': '配对电脑',
  'admin.action.device_revoked': '撤销电脑',
  'admin.detail.by_hide': '已通过隐藏该岛处理',
  'admin.detail.by_delete': '已通过删除该岛处理',
  'admin.detail.by_ban': '已通过封禁岛主处理',
  'admin.detail.private_on': '设为私密',
  'admin.detail.private_off': '设为公开',
  'admin.forbiddenTitle': '仅限管理员',
  'admin.forbidden': '此页面仅供 Hub 管理员使用。',
  'admin.error.invalid': '这个值无效（原因需要 1 到 200 个字符）。',
  'admin.error.reason': '请填写原因（1 到 200 个字符）。该账号尚未被封禁。',
  'admin.error.not_found': '未找到。',
  'admin.error.admin_target': '管理员不能封禁、隐藏或删除另一位管理员。',
  'admin.error.not_banned': '该账户没有被封禁。',
  'admin.error.no_free_name': '名称库中已没有可用的名称。',

  'auth.bannedTitle': '账户已被封禁',
  'auth.banned': '此账户已在这个 Hub 上被封禁。',
  'auth.deletedTitle': '账户刚被删除',
  'auth.deleted': '此账户已被删除。{date} 之后可以重新注册。',
  'auth.signupTitle': '新账户太多',
  'auth.signup': '今天从这个网络创建的新账户太多了。明天再试吧。',

  'error.title.notFound': '未找到',
  'error.title.slowDown': '请慢一点',
  'error.title.noEntry': '无法进入',
  'error.title.hubDown': 'Hub 出了问题',
  'error.title.wrong': '出了点问题',
  'error.msg.not_allowed': '此账户不允许登录这个 Hub。',
  'error.msg.login_expired': '登录已过期。请重新登录。',
  'error.msg.other_browser': '登录必须在同一个浏览器中开始和完成。请从头再试。',
  'error.msg.sign_in_failed': 'Google 无法确认这次登录。请再试一次。',
  'error.msg.no_google': 'Hub 无法连接 Google。请过几分钟再试。',
  'error.msg.too_many': '你操作得有点快。稍等一下再试。',
  'error.msg.not_signed_in': '你还没有登录。',
  'error.msg.forbidden': '会话已变化。请刷新页面后再试。',
  'error.msg.not_found': '没有这个页面。',
  'error.later': '请过几分钟再试。',
  'error.restart': '请从头再试。',
  'error.signInAgain': '重新登录',
  'error.toWorld': '返回世界',

  // /privacy and /terms (FR-L2, launch plan Task 1). Source: docs/policy/*-vi.md.
  'page.privacy': '隐私',
  'page.terms': '条款',
  'page.links': '关于本 Hub',
  'page.updated': '最后更新：{date}',
  'page.translation': '本文为译文。如与越南语原文有出入，以越南语版本为准。',
  'privacy.title': '隐私政策',
  'privacy.intro': 'AI Terrarium 是一个 Hub：每个人都有一座像素小岛，自己电脑上运行的 AI 编程智能体会在岛上化身为角色。本页说明 Hub 接收什么、保存什么、谁能看到什么，以及保存多久。这里写的每一条都是 Hub 代码实际做的事。',
  'privacy.s1.title': 'Hub 保存的内容',
  'privacy.s1.body': 'Hub 在数据库中为每个账户保存：\n' +
    '- 你的 Google 账户：账户 ID 和电子邮箱地址。Hub 不保存你的 Google 名字或头像。\n' +
    '- 一个为你的账户随机生成的密钥（已加密），用于生成项目别名（第 4 节）。\n' +
    '- 你的岛：名称、颜色、你搭建的布局（包括上一个版本和正在编辑的草稿）、是否设为私密，以及今天改名的次数。\n' +
    '- 已配对的电脑：每台电脑的名称（由 Hub 起，你可以修改）、操作系统、连接器版本、它见过的智能体类型（例如 claude、codex）、配对时间和最后一次发送的时间。电脑的令牌只以哈希形式保存。\n' +
    '- 配对码有效的 10 分钟内：请求配对的电脑的操作系统、连接器版本和 IP 地址，用于在确认页面上给你看（连接器不会发送电脑名字）。\n' +
    '- 登录会话：只保存 Cookie 的哈希，以及创建时间和最后使用时间。\n' +
    '- 创建账户时的 IP 地址（IPv6 则为整个 /64 地址段），用于限制同一地点每天能创建的新账户数量。\n' +
    '- 你对某座岛提交的举报（原因和备注）、发给你的通知，以及 Hub 已满时你在等候名单中的位置。\n' +
    '- 管理日志：管理员的操作和敏感操作（配对或撤销电脑、开启或关闭私密、删除岛或账户、封禁），记录时间、操作者、对象和 IP 地址。\n' +
    '智能体的状态（思考中、使用工具、等待中……）和项目别名只在你的电脑发送期间保存在 Hub 的内存中，从不写入数据库。',
  'privacy.restricted': '本 Hub 只接受部分 Google Workspace 域名，因此还会加密保存你的 Google 刷新令牌，以便每小时确认你的账户仍属于该域名。账户被删除或封禁时，Hub 会把令牌交还给 Google。',
  'privacy.s2.title': '离开你电脑的数据',
  'privacy.s2.body': '你电脑上的连接器只向 Hub 发送一个状态数据包（v1 数据包），由固定的字段列表构建：\n' +
    '- 每个智能体（最多 32 个）：由智能体会话生成的 16 位哈希码；如果是子智能体，还有父智能体的哈希码；状态（启动中、思考中、使用工具、对话中、等你回应、空闲、完成、出错）；工具类型（读取、编辑、Shell、搜索、网页、MCP、子智能体、其他）；等待原因（权限、提问、输入）；以及项目别名。\n' +
    '- 正在运行的智能体类型（claude、codex、opencode、gemini、antigravity）、数据包序号、连接器版本，以及每次启动连接器都会变化的随机码。\n' +
    '- 配对电脑时：操作系统和连接器版本。连接器不发送主机名或电脑名称；名称由 Hub 自动起（例如“Mac 1”），你可以修改。\n' +
    'Hub 忽略其他所有字段。和任何网站一样，电脑连接时 Hub 和 Cloudflare 能看到它的 IP 地址。',
  'privacy.s3.title': '永远不会离开你电脑的数据',
  'privacy.s3.body': '你的提示词、智能体的回答、工具的输入和结果、文件名和路径、项目和仓库名称、模型名称、会话 ID、主机名以及电脑上的电子邮箱，都不会发送到 Hub。',
  'privacy.s4.title': '项目别名及其局限',
  'privacy.s4.body': '为了让同一项目的智能体站在岛上同一区域，连接器用你账户的密钥对仓库名称（git 的 origin 地址，没有则用文件夹名）做 HMAC-SHA256 运算，只发送前 16 位。其他人只能看到区域的字母（A、B、C……），永远看不到别名本身。\n' +
    '局限：这个密钥由 Hub 生成并保存（用 Hub 的密钥加密），并在你配对电脑时交给连接器。因此，能控制 Hub 服务器、看到内存中的别名并用 Hub 的密钥解开账户密钥的人，可以对公开仓库的名称逐个做哈希，推测你在做哪些项目。私有或少见的名称要难猜得多。如需完全保密，请使用 Local 模式：那样什么都不会发送。',
  'privacy.s5.title': '谁能看到什么',
  'privacy.s5.body': '- 所有登录 Hub 的人：你的岛名、布局（包括招牌上的文字）、是否在线、有多少智能体在忙，以及每个智能体的状态、工具类型、父智能体和所在区域的字母。岛设为私密时，他们只看到岛是私密的，看不到任何智能体。\n' +
    '- 只有你：你的电子邮箱、你的电脑及其信息、你的布局草稿和通知。\n' +
    '- Hub 的管理员（Hub 配置中列出的邮箱）：所有人的邮箱和岛、电脑数量、附带备注的举报，以及包含 IP 地址的管理日志。管理员也看不到任何人的提示词或项目，因为 Hub 根本没有这些数据。\n' +
    '- 被举报岛的主人不会知道是谁举报的。\n' +
    'Hub 的页面没有广告，也没有分析或跟踪工具。',
  'privacy.s6.title': '保存多久',
  'privacy.s6.body': '- {signin}\n' +
    '- {device} 天内没有发送任何数据的电脑会被撤销；被撤销的电脑在 30 天后彻底删除。\n' +
    '- 一座岛如果 {idle} 天内没有任何电脑发送、主人也没有访问 Hub，就会连同账户（包括邮箱）一起删除。从未配对过电脑、也没有搭建过任何东西的岛，在你 14 天没有访问后删除。你的页面会提前 7 天提醒你。\n' +
    '- 创建账户时的 IP 地址：30 天。管理日志：180 天，其中的 IP 地址：30 天。\n' +
    '- 已处理的举报：180 天。已读通知：30 天。岛放弃的名称保留 7 天，防止有人冒充。\n' +
    '- 数据库副本：保留最近的 48 份副本，每次生成新副本时删除更早的副本（每小时生成一份，并在下面紧接着列出的操作之后另行生成，因此通常约为两天的量）；每次更新 Hub 前做的副本最多保留 30 天，服务器每晚的备份（包含这些副本）保留 14 天。每次删除账户、删除岛、撤销电脑或封禁之后的一分钟内，Hub 会请求生成一份新副本。\n' +
    '- Hub 的请求日志：每行记录时间、方法、路径（从不包含查询参数）、状态码、耗时，以及一个由 IP 地址生成的 12 位标签。生成标签的密钥在 Hub 每次启动时重新生成，只存在内存中，因此无法从标签还原地址。日志按大小轮换（3 个文件，每个 10 MB）。',
  'privacy.s6.session': '登录会话在 {session} 天未使用后失效，并且最长不超过登录后 180 天。',
  'privacy.s6.sessionRestricted': '登录会话在登录 7 天后失效（如果 Google 没有给出刷新令牌，则为 24 小时后）。',
  'privacy.s7.title': '删除账户与设为私密',
  'privacy.s7.body': '- 删除账户：打开“我的岛”，选择“删除我的账户”，然后输入岛名确认。你的岛、布局、电脑、令牌、会话、通知、你提交的举报和邮箱会立即从数据库删除。之后 7 天内该 Google 账户无法重新注册；在此期间 Hub 只保存其 Google ID 的哈希，不保存邮箱。管理日志会保留与你有关的记录（只有账户编号，没有邮箱），直到 180 天到期；旧的数据库副本按第 6 节的期限过期。\n' +
    '- 设为私密：在“我的岛”选择“设为私密”，或在电脑上运行 terrarium private on。Hub 仍会接收数据包以知道电脑是否在线，但会丢弃所有智能体，所以没人能看到你的智能体。\n' +
    '- 断开一台电脑：在“我的岛”中点该电脑旁的“撤销”，或在那台电脑上运行 terrarium disconnect。',
  'privacy.s8.title': '第三方',
  'privacy.s8.body': '- Google（登录）：Hub 从 Google 读取你的账户 ID、邮箱以及邮箱是否已验证；Google 也会发送你的名字，但 Hub 不保存。\n' +
    '- Google Fonts：页面从 Google 的服务器加载字体，所以打开页面时你的浏览器会连接 Google。\n' +
    '- Cloudflare：所有到 Hub 的连接都经过 Cloudflare（传输加密、防御攻击），因此 Cloudflare 能看到你的 IP 地址和你打开的地址。\n' +
    '- Open-Meteo：只有当你开启真实天气并输入城市时，你的浏览器才会直接查询 open-meteo.com；Hub 看不到城市名称。',
  'privacy.google': 'Hub 只向 Google 请求登录所需的 openid、email 和 profile 范围，不读取任何其他 Google 数据（不读你的 Gmail、云端硬盘、联系人或日历）。从 Google 收到的信息只用于让你登录并判断此 Hub 是否接受你的账户；绝不出售，不用于广告，也不用于训练 AI 模型。AI Terrarium 对从 Google API 获得的信息的使用和转移遵守 Google API Services User Data Policy，包括其中的 Limited Use（有限使用）要求。你可以随时在 myaccount.google.com/permissions 撤销 Hub 对你 Google 账户的访问权限。',
  'privacy.s9.title': 'Cookie 与浏览器存储',
  'privacy.s9.body': 'Hub 只设置自己的 Cookie，没有用于广告或跟踪的 Cookie：\n' +
    '- tr_sess：你的登录会话（脚本无法读取）。\n' +
    '- tr_login、tr_next、tr_consent：仅在用 Google 登录的过程中使用，有效 10 分钟。\n' +
    '- tr_flash：提交表单后的一条简短提示，有效 60 秒。\n' +
    '- tr_lang：你选择的语言，有效 1 年。\n' +
    '世界页面还会把一些设置（语言、天气、已关闭的引导等）保存在浏览器存储中；它们不会发送到 Hub。',
  'privacy.s10.title': '联系',
  'privacy.contactEmail': '关于你的数据或这些页面的问题，请写信给 Hub 的运营者：',
  'privacy.contactIssues': '关于你的数据或这些页面的问题，请在项目的 GitHub 页面提交 issue。不要在那里填写邮箱或其他个人信息；如需删除数据，请按隐私政策第 7 节自行删除账户。',
  'terms.title': '使用条款',
  'terms.intro': '登录并使用 AI Terrarium，即表示你同意以下条款。这些条款与隐私政策一同适用。',
  'terms.s1.title': 'Hub 是什么',
  'terms.s1.body': 'AI Terrarium 是一个共享空间：每个账户有一座像素小岛，你电脑上的 AI 编程智能体会在岛上化身为角色，所有登录的人都能互相观看彼此的岛。Hub 免费，由其运营者自行运行。',
  'terms.s2.title': '账户',
  'terms.s2.body': '- 你使用邮箱已验证、且本 Hub 接受的 Google 账户登录。每个账户有一座岛。\n' +
    '- Hub 已满时，新用户进入等候名单；有空位时，该空位会为你保留 14 天。\n' +
    '- 一个 IP 地址每天最多创建 5 个新账户。\n' +
    '- 你对自己配对的电脑及其发送的内容负责。只确认你自己刚刚生成的配对码。每座岛最多连接 5 台电脑。',
  'terms.s3.title': '岛名与招牌',
  'terms.s3.body': '- 名称长 3 到 24 个字符：只用一种文字的字母、数字、空格和 - . _\n' +
    '- 不得使用粗话、侮辱或仇恨言论，也不得使用冒充 Hub 或管理员的名称。招牌和布局中的所有文字遵守同样的规则。\n' +
    '- 每天最多改 3 次岛名。你放弃的名称保留 7 天，其他人无法使用。',
  'terms.s4.title': '禁止的行为',
  'terms.s4.body': '- 冒充他人、冒充 Hub 或管理员。\n' +
    '- 利用名称、招牌或举报进行骚扰、散布仇恨或发布色情内容。\n' +
    '- 试图让 Hub 过载、绕过限制、探测漏洞，或访问不属于你的数据。\n' +
    '- 批量创建账户，或把电脑的令牌用于发送该电脑自身状态以外的任何用途。',
  'terms.s5.title': '管理',
  'terms.s5.body': '- 成员可以举报一座岛。管理员可以隐藏岛、把岛改回默认名称、删除岛和封禁账户；所有这些操作都会记录在日志中。\n' +
    '- 管理员删除你的岛后，你下次访问时会得到一座新的默认岛。被封禁时，你的电脑会被断开，你也无法登录；即使账户被删除，封禁依然有效，而被封禁的账户不能自行删除。',
  'terms.s6.title': '你的电脑',
  'terms.s6.body': '- Hub 只从你的电脑接收状态：它不会在你的电脑上执行命令、加载代码或更改设置。\n' +
    '- 电脑令牌在 {device} 天未使用后过期，你也可以随时撤销一台电脑。',
  'terms.s7.title': '离开',
  'terms.s7.body': '- 你可以随时在“我的岛”删除账户。同一 Google 账户 7 天后可以重新注册。\n' +
    '- {idle} 天没有任何活动的岛和账户会被删除（见隐私政策）。',
  'terms.s8.title': '不提供保证',
  'terms.s8.body': 'Hub 按现状提供，不附带任何保证。它可能变慢、停止、被重置或关闭，数据也可能丢失（副本只按隐私政策所述的期限保存）。在法律允许的范围内，运营者不对使用 Hub 造成的任何损失负责。',
  'terms.s9.title': '变更与联系',
  'terms.s9.body': '这些条款可能会变更；页面顶部的日期是最后一次变更的日期。',
};

const es = {
  'page.foot': 'Cada agente de programación con IA en marcha es un personaje en tu isla',
  'page.justNow': 'hace un momento',
  'page.cancel': 'Cancelar',
  'page.language': 'Idioma',
  'page.loading': 'Cargando AI Terrarium…',
  'welcome.title': 'Bienvenida',
  'welcome.heading': 'Un cielo, muchas islas',
  'welcome.text': 'Cada equipo que ejecuta agentes de programación con IA es una pequeña isla con una oficina de píxeles. Inicia sesión ' +
    'para ver las islas de todos trabajando. El hub solo recibe un estado filtrado: sin nombres de sesión, sin ' +
    'carpetas, sin el contenido de los comandos.',
  'welcome.signedOut': 'Has cerrado la sesión. Vuelve a entrar cuando quieras.',
  'welcome.signIn': 'Iniciar sesión con Google',

  'device.formTitle': 'Vincular un equipo',
  'device.formHint': 'Ejecuta este comando en el ordenador donde trabaja tu agente de programación con IA. El conector mostrará allí un código de vinculación: escríbelo abajo.',
  'device.codeLabel': 'Código de vinculación',
  'device.next': 'Continuar',
  'device.confirmTitle': '¿Dejar entrar a este equipo?',
  'device.confirmDoc': 'Aprobar equipo',
  'device.nameLabel': 'Equipo',
  'device.osLabel': 'Sistema',
  'device.connectorLabel': 'Conector',
  'device.fromLabel': 'Solicitado desde',
  'device.codeShown': 'Código en tu equipo',
  'device.agoNow': 'Solicitado hace un momento',
  'device.agoOne': 'Solicitado hace 1 minuto',
  'device.ago': 'Solicitado hace {n} minutos',
  'device.unknown': 'desconocido',
  'device.warn': 'Aprueba solo si acabas de ejecutar el comando connect --hub (o de pulsar "Unirse al mundo" en la app local) en tu propio equipo y en él aparece este mismo código.',
  'device.approve': 'Aprobar',
  'device.deny': 'Rechazar',
  'device.approved': '{name} se conectará en unos segundos.',
  'device.toMe': 'Ir a mi página',
  'device.denied': 'Ese equipo no se conectará.',
  'device.error.wrongCode': 'El código es incorrecto o ha caducado.',
  'device.error.locked': 'Demasiados códigos incorrectos. La entrada de códigos queda bloqueada durante una hora.',
  'device.error.waitlist': 'Estás en la lista de espera: cuando haya sitio, se creará tu isla y podrás vincular ' +
    'equipos.',
  'device.limitTitle': 'Límite de equipos alcanzado',
  'device.limit': 'Tu isla ya tiene {n} equipos. Revoca uno en tu página primero.',
  'device.os.macos': 'Mac',
  'device.os.windows': 'Windows',
  'device.os.linux': 'Linux',
  'device.os.other': 'Otro',

  'me.title': 'Mi isla',
  'me.signOut': 'Cerrar sesión',
  'me.island': 'Tu isla',
  'me.islandName': 'Nombre de la isla',
  'me.color': 'Color de la isla',
  'me.colorHint': 'Todos lo ven en el panel de tu isla y, mientras tu isla está en línea, en el punto junto a ella en la lista.',
  'me.colorName.coral': 'Coral',
  'me.colorName.orange': 'Naranja',
  'me.colorName.yellow': 'Amarillo',
  'me.colorName.green': 'Verde',
  'me.colorName.teal': 'Verde azulado',
  'me.colorName.blue': 'Azul',
  'me.colorName.violet': 'Violeta',
  'me.colorName.pink': 'Rosa',
  'me.save': 'Guardar',
  'me.renamesLeftOne': 'Te queda 1 cambio de nombre hoy',
  'me.renamesLeft': 'Te quedan {n} cambios de nombre hoy',
  'me.renamesNone': 'Hoy no te quedan cambios de nombre. Podrás cambiarlo de nuevo {wait}.',
  'me.privateTitle': 'Privada',
  'me.privateOn': 'Tu isla es privada: los demás la ven en la lista, pero no ven sus agentes.',
  'me.privateOff': 'Tu isla es pública: los miembros con sesión iniciada ven sus agentes.',
  'me.makePrivate': 'Hacer privada',
  'me.makePublic': 'Hacer pública',
  'me.hidden': 'Un administrador ha ocultado tu isla de la lista.',
  'me.hiddenReason': 'Motivo: {reason}',
  'me.removal': 'Tu isla llevaba mucho tiempo sin actividad y se iba a eliminar el {date}. Esta visita la conserva.',
  'me.waitlist': 'El hub está lleno. Eres el número {n} de la lista de espera; tu isla se creará cuando haya sitio.',
  'me.machines': 'Equipos',
  'me.pairNew': 'Vincular un equipo',
  'me.noMachines': 'Todavía no hay equipos.',
  'me.noMachinesAgain': 'Ahora no hay equipos vinculados, así que tu isla no muestra agentes hasta que vuelvas a vincular uno.',
  'me.noMachinesHow': 'Para vincular uno, ejecuta esto en el ordenador donde trabaja tu agente de programación con IA y escribe el código que muestre en «Vincular un equipo»:',
  'me.devicesFull': 'Tu isla tiene {n} equipos, el máximo. Revoca uno para vincular otro nuevo.',
  'me.devicesLeftOne': 'Puedes vincular 1 equipo más.',
  'me.devicesLeft': 'Puedes vincular {n} equipos más.',
  'me.state.sending': 'Enviando',
  'me.state.private': 'Privado',
  'me.state.offline': 'Desconectado',
  'me.state.waiting': 'Esperando sus primeros datos',
  'me.state.connecting': 'Esperando conexión',
  'me.pendingMeta': 'Aprobado: esperando a que el equipo se conecte, lo que suele tardar unos segundos. Cuando lo haga, recarga esta página para renombrarlo o revocarlo. Si no se conecta, la aprobación caduca {wait}.',
  'me.pairedAt': 'Vinculado',
  'me.lastSent': 'último envío',
  'me.neverSent': 'nunca ha enviado',
  'me.rename': 'Renombrar',
  'me.renameOpen': 'Renombrar…',
  'me.revoke': 'Revocar',
  'me.revokeTitle': '¿Revocar {name}?',
  'me.revokeWarn': 'Deja de enviar al instante y sus agentes salen de tu isla. Para volver a usarlo tendrás que vincularlo de nuevo.',
  'me.machineName': 'Nombre del equipo',
  'me.notices': 'Avisos',
  'me.markRead': 'Marcar todo como leído',
  'me.notice.device_added': 'Se ha vinculado un equipo nuevo: {name}. ¿No has sido tú? Revócalo abajo.',
  'me.notice.removal_soon': 'Tu isla se eliminará pronto si no la visitas o ningún equipo envía datos.',
  'me.notice.island_hidden': 'Un administrador ha ocultado tu isla.',
  'me.notice.island_unhidden': 'Tu isla vuelve a estar visible.',
  'me.notice.island_renamed': 'Un administrador ha cambiado el nombre de tu isla a {name}.',
  'me.notice.island_deleted': 'Un administrador ha eliminado tu isla; ya tienes una nueva.',
  'me.notice.island_granted': 'Se ha abierto un sitio: tu isla está lista.',
  'me.done.saved': 'Guardado.',
  'me.done.privateOn': 'Tu isla ahora es privada: los demás ya no ven sus agentes.',
  'me.done.privateOff': 'Tu isla vuelve a ser pública: los miembros ven sus agentes.',
  'me.done.deviceRenamed': 'Equipo renombrado.',
  'me.done.deviceRevoked': 'Equipo revocado. Ya no puede enviar; para volver a usarlo, vincúlalo de nuevo.',
  'me.toWorld': 'Volver al mundo',
  'me.adminLink': 'Administración',
  'me.deleteLink': 'Eliminar mi cuenta',
  'me.deleteTitle': '¿Eliminar tu cuenta?',
  'me.deleteDoc': 'Eliminar cuenta',
  'me.deleteWarn': 'Se eliminarán tu isla, su diseño y todos los equipos vinculados, y se cerrará tu sesión. No se ' +
    'puede deshacer, y esta cuenta de Google no podrá registrarse de nuevo durante 7 días.',
  'me.deleteType': 'Escribe el nombre de tu isla ({name}) para confirmar.',
  'me.deleteTypeNoIsland': 'Escribe "delete" para confirmar.',
  'me.deleteButton': 'Eliminar mi cuenta',
  'me.back': 'Volver',
  'me.leftTitle': 'Cuenta eliminada',
  'me.left': 'Tu isla y tus equipos se han eliminado y has cerrado la sesión. Esta cuenta de Google podrá registrarse de nuevo después del {date}.',
  'me.toStart': 'Volver al inicio',
  'me.error.name.too_short': 'Los nombres necesitan al menos 3 caracteres.',
  'me.error.name.too_long': 'Los nombres tienen como máximo 24 caracteres.',
  'me.error.name.bad_chars': 'Usa solo letras, dígitos, espacios sueltos y - . _',
  'me.error.name.banned_word': 'Ese nombre no está permitido.',
  'me.error.name.mixed_script': 'Usa letras de un solo alfabeto: este nombre mezcla dos (por ejemplo, una letra cirílica entre letras latinas).',
  'me.error.device.too_short': 'Ponle un nombre al equipo.',
  'me.error.device.too_long': 'Los nombres de equipo tienen como máximo 32 caracteres.',
  'me.error.device.bad_chars': 'Usa solo letras, dígitos, espacios sueltos y - . _',
  'me.error.name_taken': 'Otra isla ya tiene ese nombre.',
  'me.error.name_held': 'Ese nombre se dejó hace poco y está reservado durante 7 días.',
  'me.error.rate_limited': 'Hoy ya has cambiado el nombre de tu isla 3 veces. Podrás cambiarlo de nuevo {wait} ({time}).',
  'me.error.confirm_mismatch': 'Ese no es el nombre de tu isla. No se ha eliminado nada.',
  'me.error.no_device': 'Ese equipo no está en tu isla.',
  'me.error.no_island': 'Todavía no tienes una isla.',
  'me.error.invalid': 'Ese valor no es válido.',

  'admin.title': 'Administración',
  'admin.search': 'Buscar',
  'admin.searchLabel': 'Nombre de isla, correo o id',
  'admin.reports': 'Denuncias abiertas',
  'admin.noReports': 'No hay denuncias abiertas.',
  'admin.islands': 'Islas',
  'admin.users': 'Personas',
  'admin.audit': 'Acciones recientes',
  'admin.none': 'No se ha encontrado nada.',
  'admin.resolve': 'Resolver',
  'admin.hide': 'Ocultar',
  'admin.unhide': 'Mostrar de nuevo',
  'admin.rename': 'Renombrar desde la reserva',
  'admin.delete': 'Eliminar isla',
  'admin.ban': 'Bloquear',
  'admin.unban': 'Quitar bloqueo',
  'admin.reasonLabel': 'Motivo',
  'admin.visible': 'visible',
  'admin.private': 'privada',
  'admin.hiddenFor': 'oculta: {reason}',
  'admin.hiddenBanned': 'oculta: cuenta bloqueada',
  'admin.devicesOne': '1 equipo',
  'admin.devices': '{n} equipos',
  'admin.waitlist': 'en espera',
  'admin.noIsland': 'sin isla',
  'admin.banned': 'bloqueado',
  'admin.admin': 'admin',
  'admin.created': 'creada',
  'admin.seen': 'visto',
  'admin.more': 'Más',
  'admin.reason.name': 'Nombre de isla inapropiado',
  'admin.reason.sign': 'Cartel inapropiado en la isla',
  'admin.reason.abuse': 'Acoso o abuso',
  'admin.reason.other': 'Otro motivo',
  'admin.done.hide': 'Isla oculta. Su dueño ve el motivo.',
  'admin.done.unhide': 'La isla vuelve a mostrarse.',
  'admin.done.rename': 'Isla renombrada a {name}.',
  'admin.done.delete': 'Isla eliminada. Su dueño recibe una isla nueva en su próxima visita.',
  'admin.done.ban': 'Cuenta bloqueada: sus sesiones y equipos quedan desconectados.',
  'admin.done.unban': 'Bloqueo levantado.',
  'admin.done.resolve': 'Denuncia resuelta.',
  'admin.confirm.deleteTitle': '¿Eliminar la isla {name}?',
  'admin.confirm.delete': 'Dueño: {email}. Se eliminan su diseño, sus borradores y sus equipos vinculados, y desaparece para todos al instante. El dueño conserva la cuenta y recibe una isla nueva con un nombre de la reserva en su próxima visita. No se puede deshacer.',
  'admin.confirm.renameTitle': '¿Cambiar el nombre de {name} por uno de la reserva?',
  'admin.confirm.rename': 'Dueño: {email}. La isla recibe al azar un nombre libre de la reserva y el dueño recibe un aviso. El nombre anterior queda reservado 7 días, así que nadie puede usarlo.',
  'admin.confirm.banTitle': '¿Bloquear a {email}?',
  'admin.confirm.ban': 'Sus sesiones terminan, se revocan todos sus equipos vinculados y su isla queda oculta. No podrá volver a entrar hasta que se levante el bloqueo. El motivo queda en el registro.',
  'admin.col.island': 'Isla',
  'admin.col.owner': 'Dueño',
  'admin.col.state': 'Estado',
  'admin.col.actions': 'Acciones',
  'admin.col.person': 'Persona',
  'admin.col.flags': 'Marcas',
  'admin.col.note': 'Nota',
  'admin.col.when': 'Cuándo',
  'admin.col.who': 'Por',
  'admin.col.action': 'Acción',
  'admin.col.target': 'Objetivo',
  'admin.col.detail': 'Detalle',
  'admin.col.ip': 'IP',
  'admin.system': 'el hub (automático)',
  'admin.action.island_hidden': 'ocultó una isla',
  'admin.action.island_unhidden': 'volvió a mostrar una isla',
  'admin.action.island_renamed': 'renombró una isla',
  'admin.action.island_removed': 'eliminó una isla',
  'admin.action.island_private': 'cambió la privacidad de una isla',
  'admin.action.account_removed': 'eliminó una cuenta',
  'admin.action.user_banned': 'bloqueó una cuenta',
  'admin.action.user_unbanned': 'levantó un bloqueo',
  'admin.action.report_resolved': 'resolvió una denuncia',
  'admin.action.device_approved': 'aprobó un equipo',
  'admin.action.device_denied': 'rechazó un equipo',
  'admin.action.device_paired': 'vinculó un equipo',
  'admin.action.device_revoked': 'revocó un equipo',
  'admin.detail.by_hide': 'cerrada al ocultar la isla',
  'admin.detail.by_delete': 'cerrada al eliminar la isla',
  'admin.detail.by_ban': 'cerrada al bloquear al dueño',
  'admin.detail.private_on': 'pasó a privada',
  'admin.detail.private_off': 'pasó a pública',
  'admin.forbiddenTitle': 'Solo administradores',
  'admin.forbidden': 'Esta página es para los administradores del hub.',
  'admin.error.invalid': 'Ese valor no es válido (un motivo necesita de 1 a 200 caracteres).',
  'admin.error.reason': 'Escribe un motivo de 1 a 200 caracteres. La cuenta no se ha bloqueado.',
  'admin.error.not_found': 'No encontrado.',
  'admin.error.admin_target': 'Un administrador no puede bloquear, ocultar ni eliminar a otro administrador.',
  'admin.error.not_banned': 'Esa cuenta no está bloqueada.',
  'admin.error.no_free_name': 'La reserva de nombres no tiene nombres libres.',

  'auth.bannedTitle': 'Cuenta bloqueada',
  'auth.banned': 'Esta cuenta ha sido bloqueada en este hub.',
  'auth.deletedTitle': 'Cuenta eliminada hace poco',
  'auth.deleted': 'Esta cuenta se eliminó. Podrás registrarte de nuevo después del {date}.',
  'auth.signupTitle': 'Demasiadas cuentas nuevas',
  'auth.signup': 'Hoy se han creado demasiadas cuentas nuevas desde esta red. Vuelve a intentarlo mañana.',

  'error.title.notFound': 'No encontrado',
  'error.title.slowDown': 'Un poco más despacio',
  'error.title.noEntry': 'No se puede entrar',
  'error.title.hubDown': 'El hub tiene un problema',
  'error.title.wrong': 'Algo no ha ido bien',
  'error.msg.not_allowed': 'Esta cuenta no puede iniciar sesión en el hub.',
  'error.msg.login_expired': 'El inicio de sesión ha caducado. Vuelve a iniciar sesión.',
  'error.msg.other_browser': 'El inicio de sesión debe empezar y terminar en el mismo navegador. Empieza de nuevo.',
  'error.msg.sign_in_failed': 'Google no ha podido confirmar este inicio de sesión. Inténtalo de nuevo.',
  'error.msg.no_google': 'El hub no ha podido contactar con Google. Inténtalo de nuevo en unos minutos.',
  'error.msg.too_many': 'Vas un poco rápido. Espera un momento y vuelve a intentarlo.',
  'error.msg.not_signed_in': 'No has iniciado sesión.',
  'error.msg.forbidden': 'Tu sesión ha cambiado. Recarga la página y vuelve a intentarlo.',
  'error.msg.not_found': 'Esta página no existe.',
  'error.later': 'Inténtalo de nuevo en unos minutos.',
  'error.restart': 'Empieza de nuevo desde el principio.',
  'error.signInAgain': 'Volver a iniciar sesión',
  'error.toWorld': 'Volver al mundo',

  // /privacy and /terms (FR-L2, launch plan Task 1). Source: docs/policy/*-vi.md.
  'page.privacy': 'Privacidad',
  'page.terms': 'Términos',
  'page.links': 'Sobre este hub',
  'page.updated': 'Última actualización: {date}',
  'page.translation': 'Esta es una traducción. Si difiere del original en vietnamita, prevalece la versión vietnamita.',
  'privacy.title': 'Política de privacidad',
  'privacy.intro': 'AI Terrarium es un hub donde cada persona tiene una isla de píxeles y los agentes de programación con IA de sus equipos aparecen en ella como personajes. Esta página explica qué recibe el hub, qué guarda, quién ve qué y durante cuánto tiempo. Todo lo que dice describe lo que hace el código del hub.',
  'privacy.s1.title': 'Qué guarda el hub',
  'privacy.s1.body': 'En su base de datos, para cada cuenta, el hub guarda:\n' +
    '- Tu cuenta de Google: su identificador y tu dirección de correo. El hub no guarda tu nombre ni tu foto de Google.\n' +
    '- Un secreto aleatorio de tu cuenta, cifrado, que sirve para crear los alias de proyecto (sección 4).\n' +
    '- Tu isla: su nombre, su color, el diseño que construiste (con la versión anterior y el borrador que estás editando), si es privada y cuántas veces la renombraste hoy.\n' +
    '- Tus equipos vinculados: el nombre de cada uno (lo pone el hub y puedes cambiarlo), su sistema operativo, la versión del conector, los proveedores de agentes que ha visto (por ejemplo claude, codex), cuándo se vinculó y cuándo envió por última vez. Los tokens de los equipos se guardan solo como hashes.\n' +
    '- Durante los 10 minutos que vive un código de vinculación: el sistema operativo, la versión del conector y la dirección IP del equipo que pide vincularse, para que la página de aprobación te los muestre (el conector no envía el nombre del equipo).\n' +
    '- Tus sesiones: solo un hash de la cookie, con cuándo se creó y cuándo se usó por última vez.\n' +
    '- La dirección IP desde la que se creó tu cuenta (en IPv6, todo su bloque /64), para limitar las cuentas nuevas por lugar y día.\n' +
    '- Los reportes que envías sobre una isla (motivo y nota), los avisos para ti y tu puesto en la lista de espera si el hub está lleno.\n' +
    '- Un registro de administración: las acciones de los administradores y las sensibles (vincular o revocar un equipo, activar o desactivar el modo privado, eliminar una isla o una cuenta, bloqueos), con cuándo, quién, sobre qué y la dirección IP.\n' +
    'Los estados de los agentes (pensando, usando una herramienta, esperando…) y los alias de proyecto solo están en la memoria del hub mientras tus equipos envían; nunca se escriben en la base de datos.',
  'privacy.restricted': 'Este hub solo acepta algunos dominios de Google Workspace, así que también guarda tu token de actualización de Google, cifrado, para comprobar cada hora que tu cuenta sigue perteneciendo al dominio. Cuando tu cuenta se elimina o se bloquea, el hub devuelve el token a Google.',
  'privacy.s2.title': 'Qué sale de tu equipo',
  'privacy.s2.body': 'El conector de tu equipo solo envía al hub un paquete de estado (paquete v1), construido a partir de una lista fija de campos:\n' +
    '- Por cada agente (32 como máximo): un código de 16 caracteres derivado por hash de la sesión del agente, el código de su padre si es un subagente, su estado (iniciando, pensando, usando una herramienta, hablando, esperándote, inactivo, terminado, error), el tipo de herramienta (leer, editar, shell, buscar, web, MCP, subagente, otra), por qué espera (permiso, pregunta, entrada) y su alias de proyecto.\n' +
    '- Qué proveedores de agentes están en marcha (claude, codex, opencode, gemini, antigravity), un número de paquete, la versión del conector y un código aleatorio que cambia cada vez que el conector arranca.\n' +
    '- Al vincular un equipo: su sistema operativo y la versión del conector. El conector no envía el nombre de host ni ningún nombre de equipo; el hub le pone uno (por ejemplo "Mac 1") y puedes cambiarlo.\n' +
    'El hub ignora cualquier otro campo. Como cualquier sitio web, el hub y Cloudflare ven la dirección IP de tu equipo cuando se conecta.',
  'privacy.s3.title': 'Qué nunca sale de tu equipo',
  'privacy.s3.body': 'Tus prompts, las respuestas de los agentes, las entradas y resultados de las herramientas, los nombres y rutas de archivos, los nombres de proyectos y repositorios, los nombres de modelos, los identificadores de sesión, el nombre de host y el correo de tu equipo nunca se envían al hub.',
  'privacy.s4.title': 'Los alias de proyecto y su límite',
  'privacy.s4.body': 'Para que los agentes de un mismo proyecto estén juntos en una zona de tu isla, el conector calcula un HMAC-SHA256 del nombre del repositorio (su dirección origin de git o, si no la hay, el nombre de su carpeta) con el secreto de tu cuenta y envía solo los primeros 16 caracteres. Los demás solo ven la letra de la zona (A, B, C…), nunca el alias.\n' +
    'El límite: ese secreto lo crea y lo guarda el hub (cifrado con la clave del hub), y el hub se lo entrega al conector cuando vinculas un equipo. Por eso, quien controle el servidor del hub, vea los alias en su memoria y descifre el secreto con la clave del hub, podría calcular el hash de nombres de repositorios públicos para adivinar en qué proyectos trabajas. Los nombres privados o poco comunes son mucho más difíciles de adivinar. Si necesitas un secreto total, usa el modo Local: así no se envía nada.',
  'privacy.s5.title': 'Quién ve qué',
  'privacy.s5.body': '- Todas las personas con sesión en el hub: el nombre de tu isla, su diseño (con las palabras de sus carteles), si está en línea, cuántos agentes están ocupados y, de cada agente, su estado, tipo de herramienta, padre y letra de zona. Mientras tu isla es privada, solo ven que es privada, sin agentes.\n' +
    '- Solo tú: tu correo, tus equipos y sus datos, tu borrador de diseño y tus avisos.\n' +
    '- Los administradores del hub (los correos de su configuración): el correo y la isla de todos, cuántos equipos tiene cada uno, los reportes con sus notas y el registro de administración con direcciones IP. No ven los prompts ni los proyectos de nadie, porque el hub no los tiene.\n' +
    '- A quien tiene una isla reportada no se le dice quién la reportó.\n' +
    'Las páginas del hub no llevan anuncios, ni analítica, ni rastreadores.',
  'privacy.s6.title': 'Cuánto tiempo se guarda',
  'privacy.s6.body': '- {signin}\n' +
    '- Un equipo que no envía nada durante {device} días se revoca; un equipo revocado se borra 30 días después.\n' +
    '- Una isla desde la que ningún equipo envió y cuyo dueño no visitó el hub durante {idle} días se elimina junto con la cuenta (correo incluido). Una isla que nunca se vinculó ni se construyó se elimina tras 14 días sin visitas. Tu página te avisa 7 días antes.\n' +
    '- La dirección IP de creación de la cuenta: 30 días. El registro de administración: 180 días, sus direcciones IP: 30 días.\n' +
    '- Reportes resueltos: 180 días. Avisos leídos: 30 días. El nombre que una isla deja se reserva 7 días para que nadie se haga pasar por ella.\n' +
    '- Copias de la base de datos: se guardan las 48 copias más recientes y las anteriores se borran cada vez que se hace una nueva (se hace una cada hora y tras los casos que se enumeran a continuación, así que suelen ser unos dos días); la copia hecha antes de cada actualización del hub se guarda 30 días como máximo, y la copia de seguridad nocturna del servidor (que contiene estas copias) 14 días. En el minuto siguiente a cada eliminación de cuenta o de isla, revocación de equipo o bloqueo, el hub pide una copia nueva.\n' +
    '- El registro de peticiones del hub: cada línea tiene la hora, el método, la ruta (nunca la consulta), el código de estado, la duración y una etiqueta de 12 caracteres derivada de la dirección IP con una clave que se crea de nuevo en cada arranque y solo vive en memoria, así que la dirección no se puede recuperar. El registro rota por tamaño (3 archivos de 10 MB).',
  'privacy.s6.session': 'Las sesiones terminan tras {session} días sin uso, y como mucho 180 días después de iniciar sesión.',
  'privacy.s6.sessionRestricted': 'Las sesiones terminan 7 días después de iniciar sesión (24 horas después si Google no entregó un token de actualización).',
  'privacy.s7.title': 'Eliminar tu cuenta y pasar a privado',
  'privacy.s7.body': '- Para eliminar tu cuenta, abre Mi isla, elige "Eliminar mi cuenta" y escribe el nombre de tu isla para confirmar. Tu isla, diseño, equipos, tokens, sesiones, avisos, los reportes que enviaste y tu correo se borran de la base de datos al momento. Durante 7 días esa cuenta de Google no puede volver a registrarse; mientras tanto el hub solo guarda un hash de su identificador de Google, no el correo. El registro de administración conserva tus líneas (con un número de cuenta, sin correo) hasta que caducan a los 180 días, y las copias antiguas de la base de datos caducan como dice la sección 6.\n' +
    '- Para pasar a privado, elige "Hacer privada" en Mi isla o ejecuta terrarium private on en tu equipo. El hub sigue recibiendo paquetes, para saber que el equipo está en línea, pero descarta todos los agentes, así que nadie ve los tuyos.\n' +
    '- Para desconectar un equipo, elige "Revocar" junto a él en Mi isla o ejecuta terrarium disconnect en ese equipo.',
  'privacy.s8.title': 'Terceros',
  'privacy.s8.body': '- Google, para iniciar sesión. El hub lee de Google tu identificador de cuenta, tu correo y si el correo está verificado; Google también envía tu nombre, que el hub no guarda.\n' +
    '- Google Fonts: las páginas cargan sus fuentes desde los servidores de Google, así que tu navegador se conecta a Google al abrir una página.\n' +
    '- Cloudflare: toda conexión al hub pasa por Cloudflare (cifrado en tránsito, protección contra ataques), así que Cloudflare ve tu dirección IP y las direcciones que abres.\n' +
    '- Open-Meteo: solo si activas el tiempo real y escribes una ciudad, tu navegador consulta directamente open-meteo.com; el hub nunca ve la ciudad.',
  'privacy.google': 'El hub solo pide a Google los permisos de inicio de sesión openid, email y profile, y no lee ningún otro dato de Google: ni tu Gmail, ni Drive, ni tus contactos o tu calendario. Lo que recibe de Google solo sirve para iniciar tu sesión y decidir si este hub acepta tu cuenta; nunca se vende, nunca se usa para publicidad y nunca se usa para entrenar modelos de IA. El uso y la transferencia por parte de AI Terrarium de la información recibida de las API de Google cumplen la Google API Services User Data Policy, incluidos los requisitos de Limited Use (uso limitado). Puedes quitar el acceso del hub a tu cuenta de Google en cualquier momento en myaccount.google.com/permissions.',
  'privacy.s9.title': 'Cookies y almacenamiento del navegador',
  'privacy.s9.body': 'El hub solo pone sus propias cookies, ninguna de publicidad ni de seguimiento:\n' +
    '- tr_sess: tu sesión (los scripts no pueden leerla).\n' +
    '- tr_login, tr_next, tr_consent: solo mientras inicias sesión con Google; duran 10 minutos.\n' +
    '- tr_flash: un aviso breve después de enviar un formulario; dura 60 segundos.\n' +
    '- tr_lang: el idioma que elegiste; dura un año.\n' +
    'La página del mundo también guarda algunos ajustes (idioma, tiempo, guías que cerraste…) en el almacenamiento de tu navegador; no se envían al hub.',
  'privacy.s10.title': 'Contacto',
  'privacy.contactEmail': 'Para preguntas sobre tus datos o sobre estas páginas, escribe a quien opera el hub:',
  'privacy.contactIssues': 'Para preguntas sobre tus datos o sobre estas páginas, abre un issue en la página de GitHub del proyecto. No pongas allí tu correo ni otros datos personales: para borrar tus datos, elimina tu cuenta tú mismo, como dice la sección 7 de la política de privacidad.',
  'terms.title': 'Términos de uso',
  'terms.intro': 'Al iniciar sesión en AI Terrarium y usarlo, aceptas estos términos. Van junto con la política de privacidad.',
  'terms.s1.title': 'Qué es el hub',
  'terms.s1.body': 'AI Terrarium es un lugar compartido: cada cuenta tiene una isla de píxeles, los agentes de programación con IA de tus equipos aparecen en ella como personajes y todas las personas con sesión pueden ver las islas de las demás. El hub es gratuito y lo gestiona su operador.',
  'terms.s2.title': 'Tu cuenta',
  'terms.s2.body': '- Inicias sesión con una cuenta de Google con el correo verificado y que este hub acepte. Cada cuenta tiene una isla.\n' +
    '- Cuando el hub está lleno, las personas nuevas entran en una lista de espera; cuando se libera un puesto, se te reserva durante 14 días.\n' +
    '- Una dirección IP puede crear como máximo 5 cuentas nuevas al día.\n' +
    '- Eres responsable de los equipos que vinculas y de lo que envían. Aprueba solo un código de vinculación que acabes de crear tú. Una isla tiene como máximo 5 equipos.',
  'terms.s3.title': 'Nombres de isla y carteles',
  'terms.s3.body': '- Un nombre tiene de 3 a 24 caracteres: letras de un solo alfabeto, dígitos, espacios y - . _\n' +
    '- Nada de groserías, insultos ni odio, ni nombres que se hagan pasar por el hub o sus administradores. Los carteles y todas las demás palabras de tu diseño siguen las mismas reglas.\n' +
    '- Puedes renombrar tu isla 3 veces al día. El nombre que dejas se reserva 7 días para que nadie más lo tome.',
  'terms.s4.title': 'Lo que no debes hacer',
  'terms.s4.body': '- Hacerte pasar por otra persona, por el hub o por sus administradores.\n' +
    '- Usar nombres, carteles o reportes para acosar, difundir odio o publicar contenido sexual.\n' +
    '- Intentar sobrecargar el hub, saltarte sus límites, buscarle vulnerabilidades o acceder a datos que no son tuyos.\n' +
    '- Crear cuentas en masa, o usar el token de un equipo para algo que no sea enviar el estado de ese mismo equipo.',
  'terms.s5.title': 'Moderación',
  'terms.s5.body': '- Los miembros pueden reportar una isla. Los administradores pueden ocultar una isla, cambiarle el nombre por uno predeterminado, eliminarla y bloquear una cuenta; cada una de esas acciones queda registrada.\n' +
    '- Si un administrador elimina tu isla, en tu próxima visita recibes una isla predeterminada nueva. Un bloqueo desconecta tus equipos y te impide iniciar sesión; se mantiene aunque la cuenta se elimine, y una cuenta bloqueada no puede eliminarse a sí misma.',
  'terms.s6.title': 'Tus equipos',
  'terms.s6.body': '- El hub solo recibe el estado de tus equipos: no ejecuta órdenes, no carga código ni cambia ajustes en ellos.\n' +
    '- El token de un equipo caduca tras {device} días sin uso, y puedes revocar un equipo en cualquier momento.',
  'terms.s7.title': 'Irte',
  'terms.s7.body': '- Puedes eliminar tu cuenta en cualquier momento desde Mi isla. La misma cuenta de Google puede volver a registrarse 7 días después.\n' +
    '- Una isla y su cuenta se eliminan tras {idle} días sin actividad (consulta la política de privacidad).',
  'terms.s8.title': 'Sin garantía',
  'terms.s8.body': 'El hub se ofrece tal cual, sin ninguna garantía. Puede ir lento, detenerse, reiniciarse o cerrar, y pueden perderse datos (las copias se guardan solo como dice la política de privacidad). En la medida en que la ley lo permita, el operador no responde de ninguna pérdida derivada del uso del hub.',
  'terms.s9.title': 'Cambios y contacto',
  'terms.s9.body': 'Estos términos pueden cambiar; la fecha de arriba indica cuándo cambiaron por última vez.',
};

const th = {
  'page.foot': 'เอเจนต์ AI เขียนโค้ดแต่ละตัวที่กำลังทำงานคือตัวละครหนึ่งตัวบนเกาะของคุณ',
  'page.justNow': 'เมื่อสักครู่',
  'page.cancel': 'ยกเลิก',
  'page.language': 'ภาษา',
  'page.loading': 'กำลังโหลด AI Terrarium…',
  'welcome.title': 'ยินดีต้อนรับ',
  'welcome.heading': 'ท้องฟ้าเดียว หลายเกาะ',
  'welcome.text': 'ทุกเครื่องที่รันเอเจนต์ AI เขียนโค้ดคือเกาะเล็ก ๆ ที่มีออฟฟิศพิกเซล ลงชื่อเข้าใช้เพื่อดูเกาะของทุกคน' +
    'ขณะทำงาน ฮับรับเฉพาะสถานะที่กรองแล้ว: ไม่มีชื่อเซสชัน ไม่มีโฟลเดอร์ ไม่มีเนื้อหาคำสั่ง',
  'welcome.signedOut': 'คุณออกจากระบบแล้ว ลงชื่อเข้าใช้อีกครั้งได้ทุกเมื่อ',
  'welcome.signIn': 'ลงชื่อเข้าใช้ด้วย Google',

  'device.formTitle': 'จับคู่เครื่อง',
  'device.formHint': 'รันคำสั่งนี้บนคอมพิวเตอร์ที่เอเจนต์เขียนโค้ด AI ของคุณทำงานอยู่ ตัวเชื่อมต่อจะแสดงรหัสจับคู่บนเครื่องนั้น แล้วพิมพ์รหัสนั้นลงด้านล่าง',
  'device.codeLabel': 'รหัสจับคู่',
  'device.next': 'ดำเนินการต่อ',
  'device.confirmTitle': 'ให้เครื่องนี้เข้ามาไหม?',
  'device.confirmDoc': 'อนุมัติเครื่อง',
  'device.nameLabel': 'เครื่อง',
  'device.osLabel': 'ระบบ',
  'device.connectorLabel': 'ตัวเชื่อมต่อ',
  'device.fromLabel': 'ส่งคำขอจาก',
  'device.codeShown': 'รหัสบนเครื่องของคุณ',
  'device.agoNow': 'ขอเมื่อสักครู่',
  'device.agoOne': 'ขอเมื่อ 1 นาทีที่แล้ว',
  'device.ago': 'ขอเมื่อ {n} นาทีที่แล้ว',
  'device.unknown': 'ไม่ทราบ',
  'device.warn': 'อนุมัติเฉพาะเมื่อคุณเพิ่งรันคำสั่ง connect --hub (หรือกด "เข้าร่วมโลก" ในแอปบนเครื่อง) บนเครื่องของคุณเอง และเครื่องนั้นแสดงรหัสเดียวกันนี้',
  'device.approve': 'อนุมัติ',
  'device.deny': 'ปฏิเสธ',
  'device.approved': '{name} จะเชื่อมต่อภายในไม่กี่วินาที',
  'device.toMe': 'ไปที่หน้าของฉัน',
  'device.denied': 'เครื่องนั้นจะไม่ถูกเชื่อมต่อ',
  'device.error.wrongCode': 'รหัสไม่ถูกต้องหรือหมดอายุแล้ว',
  'device.error.locked': 'ใส่รหัสผิดหลายครั้งเกินไป การใส่รหัสถูกระงับเป็นเวลาหนึ่งชั่วโมง',
  'device.error.waitlist': 'คุณอยู่ในรายชื่อรอ: เมื่อมีที่ว่าง เกาะของคุณจะถูกสร้างและคุณจะจับคู่เครื่องได้',
  'device.limitTitle': 'ครบจำนวนเครื่องแล้ว',
  'device.limit': 'เกาะของคุณมีเครื่องอยู่แล้ว {n} เครื่อง ยกเลิกหนึ่งเครื่องในหน้าของคุณก่อน',
  'device.os.macos': 'Mac',
  'device.os.windows': 'Windows',
  'device.os.linux': 'Linux',
  'device.os.other': 'อื่น ๆ',

  'me.title': 'เกาะของฉัน',
  'me.signOut': 'ออกจากระบบ',
  'me.island': 'เกาะของคุณ',
  'me.islandName': 'ชื่อเกาะ',
  'me.color': 'สีของเกาะ',
  'me.colorHint': 'ทุกคนเห็นสีนี้ในแผงเกาะของคุณ และที่จุดข้างชื่อเกาะในรายการขณะที่เกาะออนไลน์',
  'me.colorName.coral': 'ปะการัง',
  'me.colorName.orange': 'ส้ม',
  'me.colorName.yellow': 'เหลือง',
  'me.colorName.green': 'เขียว',
  'me.colorName.teal': 'เขียวอมฟ้า',
  'me.colorName.blue': 'น้ำเงิน',
  'me.colorName.violet': 'ม่วง',
  'me.colorName.pink': 'ชมพู',
  'me.save': 'บันทึก',
  'me.renamesLeftOne': 'วันนี้เปลี่ยนชื่อได้อีก 1 ครั้ง',
  'me.renamesLeft': 'วันนี้เปลี่ยนชื่อได้อีก {n} ครั้ง',
  'me.renamesNone': 'วันนี้เปลี่ยนชื่อครบแล้ว เปลี่ยนได้อีกครั้ง {wait}',
  'me.privateTitle': 'ส่วนตัว',
  'me.privateOn': 'เกาะของคุณเป็นแบบส่วนตัว: คนอื่นเห็นเกาะในรายการ แต่ไม่เห็นเอเจนต์',
  'me.privateOff': 'เกาะของคุณเป็นแบบสาธารณะ: สมาชิกที่ลงชื่อเข้าใช้เห็นเอเจนต์บนเกาะ',
  'me.makePrivate': 'ตั้งเป็นส่วนตัว',
  'me.makePublic': 'ตั้งเป็นสาธารณะ',
  'me.hidden': 'ผู้ดูแลได้ซ่อนเกาะของคุณจากรายการ',
  'me.hiddenReason': 'เหตุผล: {reason}',
  'me.removal': 'เกาะของคุณไม่มีความเคลื่อนไหวมานานและกำหนดจะถูกลบในวันที่ {date} การเข้ามาครั้งนี้ทำให้เกาะยังอยู่',
  'me.waitlist': 'ฮับเต็มแล้ว คุณอยู่ลำดับที่ {n} ในรายชื่อรอ เกาะของคุณจะถูกสร้างเมื่อมีที่ว่าง',
  'me.machines': 'เครื่อง',
  'me.pairNew': 'จับคู่เครื่อง',
  'me.noMachines': 'ยังไม่มีเครื่อง',
  'me.noMachinesAgain': 'ตอนนี้ไม่มีเครื่องที่จับคู่ไว้ เกาะของคุณจึงไม่มีเอเจนต์จนกว่าจะจับคู่เครื่องใหม่',
  'me.noMachinesHow': 'หากจะจับคู่ ให้รันคำสั่งนี้บนคอมพิวเตอร์ที่ใช้เอเจนต์เขียนโค้ด AI แล้วพิมพ์รหัสที่แสดงในหน้า "จับคู่เครื่อง":',
  'me.devicesFull': 'เกาะของคุณมี {n} เครื่องแล้ว ซึ่งเป็นจำนวนสูงสุด เพิกถอนหนึ่งเครื่องก่อนจึงจะจับคู่เครื่องใหม่ได้',
  'me.devicesLeftOne': 'จับคู่ได้อีก 1 เครื่อง',
  'me.devicesLeft': 'จับคู่ได้อีก {n} เครื่อง',
  'me.state.sending': 'กำลังส่ง',
  'me.state.private': 'ส่วนตัว',
  'me.state.offline': 'ออฟไลน์',
  'me.state.waiting': 'กำลังรอข้อมูลแรก',
  'me.state.connecting': 'รอการเชื่อมต่อ',
  'me.pendingMeta': 'อนุมัติแล้ว: กำลังรอให้เครื่องเชื่อมต่อ ซึ่งปกติใช้เวลาไม่กี่วินาที เมื่อเชื่อมต่อแล้วให้โหลดหน้านี้ใหม่เพื่อเปลี่ยนชื่อหรือยกเลิกเครื่อง ถ้าไม่เชื่อมต่อ การอนุมัติจะหมดอายุ {wait}',
  'me.pairedAt': 'จับคู่เมื่อ',
  'me.lastSent': 'ส่งล่าสุด',
  'me.neverSent': 'ยังไม่เคยส่ง',
  'me.rename': 'เปลี่ยนชื่อ',
  'me.renameOpen': 'เปลี่ยนชื่อ…',
  'me.revoke': 'ยกเลิก',
  'me.revokeTitle': 'เพิกถอน {name} ไหม',
  'me.revokeWarn': 'เครื่องจะหยุดส่งทันที และเอเจนต์ของเครื่องจะออกจากเกาะของคุณ หากจะใช้อีกต้องจับคู่ใหม่',
  'me.machineName': 'ชื่อเครื่อง',
  'me.notices': 'การแจ้งเตือน',
  'me.markRead': 'ทำเครื่องหมายว่าอ่านแล้วทั้งหมด',
  'me.notice.device_added': 'มีการจับคู่เครื่องใหม่: {name} ถ้าไม่ใช่คุณ ให้ยกเลิกด้านล่าง',
  'me.notice.removal_soon': 'เกาะของคุณจะถูกลบเร็ว ๆ นี้ หากคุณไม่เข้ามาหรือไม่มีเครื่องส่งข้อมูล',
  'me.notice.island_hidden': 'ผู้ดูแลได้ซ่อนเกาะของคุณ',
  'me.notice.island_unhidden': 'เกาะของคุณกลับมาแสดงแล้ว',
  'me.notice.island_renamed': 'ผู้ดูแลได้เปลี่ยนชื่อเกาะของคุณเป็น {name}',
  'me.notice.island_deleted': 'ผู้ดูแลได้ลบเกาะของคุณ คุณได้เกาะใหม่แล้ว',
  'me.notice.island_granted': 'มีที่ว่างแล้ว: เกาะของคุณพร้อมแล้ว',
  'me.done.saved': 'บันทึกแล้ว',
  'me.done.privateOn': 'เกาะของคุณเป็นส่วนตัวแล้ว คนอื่นจะไม่เห็นเอเจนต์บนเกาะอีก',
  'me.done.privateOff': 'เกาะของคุณกลับเป็นสาธารณะแล้ว สมาชิกจะเห็นเอเจนต์บนเกาะ',
  'me.done.deviceRenamed': 'เปลี่ยนชื่อเครื่องแล้ว',
  'me.done.deviceRevoked': 'เพิกถอนเครื่องแล้ว เครื่องนั้นส่งข้อมูลไม่ได้อีก หากจะใช้อีกต้องจับคู่ใหม่',
  'me.toWorld': 'กลับไปที่โลก',
  'me.adminLink': 'ผู้ดูแล',
  'me.deleteLink': 'ลบบัญชีของฉัน',
  'me.deleteTitle': 'ลบบัญชีของคุณไหม?',
  'me.deleteDoc': 'ลบบัญชี',
  'me.deleteWarn': 'เกาะ ผังของเกาะ และทุกเครื่องที่จับคู่ไว้จะถูกลบ และคุณจะถูกออกจากระบบ ไม่สามารถย้อนกลับได้ ' +
    'และบัญชี Google นี้จะสมัครใหม่ไม่ได้เป็นเวลา 7 วัน',
  'me.deleteType': 'พิมพ์ชื่อเกาะของคุณ ({name}) เพื่อยืนยัน',
  'me.deleteTypeNoIsland': 'พิมพ์ "delete" เพื่อยืนยัน',
  'me.deleteButton': 'ลบบัญชีของฉัน',
  'me.back': 'ย้อนกลับ',
  'me.leftTitle': 'ลบบัญชีแล้ว',
  'me.left': 'เกาะและเครื่องของคุณถูกลบแล้ว และคุณออกจากระบบแล้ว บัญชี Google นี้สมัครใหม่ได้หลังวันที่ {date}',
  'me.toStart': 'กลับไปหน้าแรก',
  'me.error.name.too_short': 'ชื่อต้องมีอย่างน้อย 3 ตัวอักษร',
  'me.error.name.too_long': 'ชื่อยาวได้ไม่เกิน 24 ตัวอักษร',
  'me.error.name.bad_chars': 'ใช้ได้เฉพาะตัวอักษร ตัวเลข ช่องว่างเดี่ยว และ - . _',
  'me.error.name.banned_word': 'ไม่อนุญาตให้ใช้ชื่อนี้',
  'me.error.name.mixed_script': 'ใช้ตัวอักษรจากระบบเดียวเท่านั้น ชื่อนี้ปนกันสองระบบ (เช่น มีอักษรซีริลลิกปนอยู่ในอักษรละติน)',
  'me.error.device.too_short': 'ตั้งชื่อให้เครื่อง',
  'me.error.device.too_long': 'ชื่อเครื่องยาวได้ไม่เกิน 32 ตัวอักษร',
  'me.error.device.bad_chars': 'ใช้ได้เฉพาะตัวอักษร ตัวเลข ช่องว่างเดี่ยว และ - . _',
  'me.error.name_taken': 'มีเกาะอื่นใช้ชื่อนี้แล้ว',
  'me.error.name_held': 'ชื่อนี้เพิ่งถูกปล่อยและถูกสงวนไว้ 7 วัน',
  'me.error.rate_limited': 'วันนี้คุณเปลี่ยนชื่อเกาะไปแล้ว 3 ครั้ง จะเปลี่ยนได้อีกครั้ง {wait} ({time})',
  'me.error.confirm_mismatch': 'นั่นไม่ใช่ชื่อเกาะของคุณ ยังไม่มีอะไรถูกลบ',
  'me.error.no_device': 'เครื่องนั้นไม่ได้อยู่บนเกาะของคุณ',
  'me.error.no_island': 'คุณยังไม่มีเกาะ',
  'me.error.invalid': 'ค่านี้ไม่ถูกต้อง',

  'admin.title': 'ผู้ดูแล',
  'admin.search': 'ค้นหา',
  'admin.searchLabel': 'ชื่อเกาะ อีเมล หรือ id',
  'admin.reports': 'รายงานที่ยังไม่จัดการ',
  'admin.noReports': 'ไม่มีรายงานที่ยังไม่จัดการ',
  'admin.islands': 'เกาะ',
  'admin.users': 'ผู้ใช้',
  'admin.audit': 'การกระทำล่าสุด',
  'admin.none': 'ไม่พบข้อมูล',
  'admin.resolve': 'ทำเครื่องหมายว่าจัดการแล้ว',
  'admin.hide': 'ซ่อน',
  'admin.unhide': 'แสดงอีกครั้ง',
  'admin.rename': 'เปลี่ยนชื่อจากคลังชื่อ',
  'admin.delete': 'ลบเกาะ',
  'admin.ban': 'ระงับ',
  'admin.unban': 'ยกเลิกการระงับ',
  'admin.reasonLabel': 'เหตุผล',
  'admin.visible': 'แสดงอยู่',
  'admin.private': 'ส่วนตัว',
  'admin.hiddenFor': 'ซ่อนอยู่: {reason}',
  'admin.hiddenBanned': 'ซ่อนอยู่: บัญชีถูกระงับ',
  'admin.devicesOne': '1 เครื่อง',
  'admin.devices': '{n} เครื่อง',
  'admin.waitlist': 'รออยู่',
  'admin.noIsland': 'ไม่มีเกาะ',
  'admin.banned': 'ถูกระงับ',
  'admin.admin': 'ผู้ดูแล',
  'admin.created': 'สร้างเมื่อ',
  'admin.seen': 'เข้ามาล่าสุด',
  'admin.more': 'เพิ่มเติม',
  'admin.reason.name': 'ชื่อเกาะไม่เหมาะสม',
  'admin.reason.sign': 'ป้ายบนเกาะไม่เหมาะสม',
  'admin.reason.abuse': 'การคุกคามหรือการละเมิด',
  'admin.reason.other': 'เหตุผลอื่น ๆ',
  'admin.done.hide': 'ซ่อนเกาะแล้ว เจ้าของเกาะจะเห็นเหตุผล',
  'admin.done.unhide': 'แสดงเกาะอีกครั้งแล้ว',
  'admin.done.rename': 'เปลี่ยนชื่อเกาะเป็น {name} แล้ว',
  'admin.done.delete': 'ลบเกาะแล้ว เจ้าของจะได้เกาะใหม่เมื่อเข้ามาครั้งถัดไป',
  'admin.done.ban': 'ระงับบัญชีแล้ว เซสชันและเครื่องทั้งหมดของบัญชีนี้ถูกตัดการเชื่อมต่อ',
  'admin.done.unban': 'ยกเลิกการระงับแล้ว',
  'admin.done.resolve': 'ทำเครื่องหมายว่าจัดการรายงานแล้ว',
  'admin.confirm.deleteTitle': 'ลบเกาะ {name} ไหม',
  'admin.confirm.delete': 'เจ้าของ: {email} เลย์เอาต์ ฉบับร่าง และเครื่องที่จับคู่ไว้จะถูกลบ และเกาะจะหายไปจากทุกคนทันที เจ้าของยังมีบัญชีอยู่ และจะได้เกาะใหม่ที่ใช้ชื่อจากคลังเมื่อเข้ามาครั้งถัดไป ย้อนกลับไม่ได้',
  'admin.confirm.renameTitle': 'เปลี่ยนชื่อ {name} เป็นชื่อจากคลังไหม',
  'admin.confirm.rename': 'เจ้าของ: {email} เกาะจะได้ชื่อว่างจากคลังแบบสุ่ม และเจ้าของจะได้รับแจ้ง ชื่อเดิมจะถูกกันไว้ 7 วัน จึงไม่มีใครใช้ได้',
  'admin.confirm.banTitle': 'ระงับ {email} ไหม',
  'admin.confirm.ban': 'เซสชันทั้งหมดจะสิ้นสุด เครื่องที่จับคู่ไว้ทุกเครื่องจะถูกเพิกถอน และเกาะจะถูกซ่อน เจ้าของบัญชีจะลงชื่อเข้าใช้ไม่ได้จนกว่าจะยกเลิกการระงับ เหตุผลจะถูกบันทึกไว้ในบันทึกการดำเนินการ',
  'admin.col.island': 'เกาะ',
  'admin.col.owner': 'เจ้าของ',
  'admin.col.state': 'สถานะ',
  'admin.col.actions': 'การดำเนินการ',
  'admin.col.person': 'ผู้ใช้',
  'admin.col.flags': 'สถานะพิเศษ',
  'admin.col.note': 'หมายเหตุ',
  'admin.col.when': 'เมื่อ',
  'admin.col.who': 'ผู้ดำเนินการ',
  'admin.col.action': 'การดำเนินการ',
  'admin.col.target': 'เป้าหมาย',
  'admin.col.detail': 'รายละเอียด',
  'admin.col.ip': 'IP',
  'admin.system': 'ฮับ (อัตโนมัติ)',
  'admin.action.island_hidden': 'ซ่อนเกาะ',
  'admin.action.island_unhidden': 'แสดงเกาะอีกครั้ง',
  'admin.action.island_renamed': 'เปลี่ยนชื่อเกาะ',
  'admin.action.island_removed': 'ลบเกาะ',
  'admin.action.island_private': 'เปลี่ยนการตั้งค่าส่วนตัวของเกาะ',
  'admin.action.account_removed': 'ลบบัญชี',
  'admin.action.user_banned': 'ระงับบัญชี',
  'admin.action.user_unbanned': 'ยกเลิกการระงับ',
  'admin.action.report_resolved': 'จัดการรายงาน',
  'admin.action.device_approved': 'อนุมัติเครื่อง',
  'admin.action.device_denied': 'ปฏิเสธเครื่อง',
  'admin.action.device_paired': 'จับคู่เครื่อง',
  'admin.action.device_revoked': 'เพิกถอนเครื่อง',
  'admin.detail.by_hide': 'จัดการแล้วด้วยการซ่อนเกาะ',
  'admin.detail.by_delete': 'จัดการแล้วด้วยการลบเกาะ',
  'admin.detail.by_ban': 'จัดการแล้วด้วยการระงับเจ้าของเกาะ',
  'admin.detail.private_on': 'เปลี่ยนเป็นส่วนตัว',
  'admin.detail.private_off': 'เปลี่ยนเป็นสาธารณะ',
  'admin.forbiddenTitle': 'เฉพาะผู้ดูแล',
  'admin.forbidden': 'หน้านี้สำหรับผู้ดูแลของฮับเท่านั้น',
  'admin.error.invalid': 'ค่านี้ไม่ถูกต้อง (เหตุผลต้องมี 1 ถึง 200 ตัวอักษร)',
  'admin.error.reason': 'ใส่เหตุผล 1 ถึง 200 ตัวอักษร บัญชียังไม่ถูกระงับ',
  'admin.error.not_found': 'ไม่พบ',
  'admin.error.admin_target': 'ผู้ดูแลไม่สามารถระงับ ซ่อน หรือลบผู้ดูแลคนอื่นได้',
  'admin.error.not_banned': 'บัญชีนั้นไม่ได้ถูกระงับ',
  'admin.error.no_free_name': 'คลังชื่อไม่มีชื่อว่างเหลือแล้ว',

  'auth.bannedTitle': 'บัญชีถูกระงับ',
  'auth.banned': 'บัญชีนี้ถูกระงับบนฮับนี้',
  'auth.deletedTitle': 'บัญชีเพิ่งถูกลบ',
  'auth.deleted': 'บัญชีนี้ถูกลบแล้ว คุณสมัครใหม่ได้หลังวันที่ {date}',
  'auth.signupTitle': 'บัญชีใหม่มากเกินไป',
  'auth.signup': 'วันนี้มีการสร้างบัญชีใหม่จากเครือข่ายนี้มากเกินไป ลองใหม่พรุ่งนี้',

  'error.title.notFound': 'ไม่พบ',
  'error.title.slowDown': 'ช้าลงอีกนิด',
  'error.title.noEntry': 'เข้าไม่ได้',
  'error.title.hubDown': 'ฮับมีปัญหา',
  'error.title.wrong': 'มีบางอย่างไม่ถูกต้อง',
  'error.msg.not_allowed': 'บัญชีนี้ไม่ได้รับอนุญาตให้ลงชื่อเข้าใช้ฮับ',
  'error.msg.login_expired': 'การลงชื่อเข้าใช้หมดอายุแล้ว ลองลงชื่อเข้าใช้อีกครั้ง',
  'error.msg.other_browser': 'การลงชื่อเข้าใช้ต้องเริ่มและจบในเบราว์เซอร์เดียวกัน เริ่มใหม่ตั้งแต่ต้น',
  'error.msg.sign_in_failed': 'Google ยืนยันการลงชื่อเข้าใช้ครั้งนี้ไม่ได้ ลองอีกครั้ง',
  'error.msg.no_google': 'ฮับติดต่อ Google ไม่ได้ ลองใหม่ในอีกไม่กี่นาที',
  'error.msg.too_many': 'คุณทำเร็วไปหน่อย รอสักครู่แล้วลองใหม่',
  'error.msg.not_signed_in': 'คุณยังไม่ได้ลงชื่อเข้าใช้',
  'error.msg.forbidden': 'เซสชันของคุณเปลี่ยนไป โหลดหน้าใหม่แล้วลองอีกครั้ง',
  'error.msg.not_found': 'ไม่มีหน้านี้',
  'error.later': 'ลองใหม่ในอีกไม่กี่นาที',
  'error.restart': 'เริ่มใหม่ตั้งแต่ต้น',
  'error.signInAgain': 'ลงชื่อเข้าใช้อีกครั้ง',
  'error.toWorld': 'กลับไปที่โลก',

  // /privacy and /terms (FR-L2, launch plan Task 1). Source: docs/policy/*-vi.md.
  'page.privacy': 'ความเป็นส่วนตัว',
  'page.terms': 'ข้อกำหนด',
  'page.links': 'เกี่ยวกับฮับนี้',
  'page.updated': 'อัปเดตล่าสุด {date}',
  'page.translation': 'นี่คือฉบับแปล หากมีข้อความต่างจากต้นฉบับภาษาเวียดนาม ให้ถือฉบับภาษาเวียดนามเป็นหลัก',
  'privacy.title': 'นโยบายความเป็นส่วนตัว',
  'privacy.intro': 'AI Terrarium คือฮับที่ทุกคนมีเกาะพิกเซลของตัวเอง และเอเจนต์ AI เขียนโค้ดบนเครื่องของแต่ละคนจะปรากฏบนเกาะเป็นตัวละคร หน้านี้อธิบายว่าฮับรับอะไร เก็บอะไร ใครเห็นอะไร และเก็บไว้นานเท่าใด ทุกข้อในหน้านี้ตรงกับสิ่งที่โค้ดของฮับทำจริง',
  'privacy.s1.title': 'สิ่งที่ฮับเก็บไว้',
  'privacy.s1.body': 'ในฐานข้อมูล ฮับเก็บข้อมูลต่อไปนี้ของแต่ละบัญชี\n' +
    '- บัญชี Google: รหัสบัญชีและอีเมล ฮับไม่เก็บชื่อหรือรูปใน Google ของคุณ\n' +
    '- ค่าลับแบบสุ่มของบัญชีคุณ (เข้ารหัสแล้ว) ใช้สร้างชื่อแฝงของโปรเจกต์ (ข้อ 4)\n' +
    '- เกาะของคุณ: ชื่อ สี เลย์เอาต์ที่คุณสร้าง (รวมฉบับก่อนหน้าและฉบับร่างที่กำลังแก้) สถานะส่วนตัว และจำนวนครั้งที่เปลี่ยนชื่อในวันนี้\n' +
    '- เครื่องที่จับคู่ไว้: ชื่อของแต่ละเครื่อง (ฮับตั้งให้ และคุณเปลี่ยนได้) ระบบปฏิบัติการ เวอร์ชันของคอนเน็กเตอร์ ชนิดเอเจนต์ที่เครื่องเคยเห็น (เช่น claude, codex) เวลาที่จับคู่และเวลาที่ส่งล่าสุด โทเค็นของเครื่องเก็บเป็นค่าแฮชเท่านั้น\n' +
    '- ระหว่าง 10 นาทีที่รหัสจับคู่ยังใช้ได้: ระบบปฏิบัติการ เวอร์ชันของตัวเชื่อมต่อ และที่อยู่ IP ของเครื่องที่ขอจับคู่ เพื่อแสดงให้คุณดูในหน้าอนุมัติ (ตัวเชื่อมต่อไม่ส่งชื่อเครื่อง)\n' +
    '- เซสชันการเข้าสู่ระบบ: เก็บเฉพาะค่าแฮชของคุกกี้ พร้อมเวลาที่สร้างและเวลาที่ใช้ล่าสุด\n' +
    '- ที่อยู่ IP ตอนสร้างบัญชี (สำหรับ IPv6 คือทั้งบล็อก /64) เพื่อจำกัดจำนวนบัญชีใหม่ต่อวันจากที่เดียวกัน\n' +
    '- รายงานที่คุณส่งเกี่ยวกับเกาะ (เหตุผลและหมายเหตุ) การแจ้งเตือนถึงคุณ และลำดับของคุณในรายชื่อรอเมื่อฮับเต็ม\n' +
    '- บันทึกการดูแลระบบ: การกระทำของแอดมินและการกระทำที่สำคัญ (จับคู่หรือยกเลิกเครื่อง เปิดหรือปิดโหมดส่วนตัว ลบเกาะหรือบัญชี ระงับบัญชี) พร้อมเวลา ผู้กระทำ สิ่งที่ถูกกระทำ และที่อยู่ IP\n' +
    'สถานะของเอเจนต์ (กำลังคิด ใช้เครื่องมือ รออยู่…) และชื่อแฝงของโปรเจกต์อยู่ในหน่วยความจำของฮับเฉพาะตอนที่เครื่องของคุณกำลังส่งเท่านั้น และไม่เคยถูกเขียนลงฐานข้อมูล',
  'privacy.restricted': 'ฮับนี้รับเฉพาะบางโดเมนของ Google Workspace จึงเก็บรีเฟรชโทเค็นของ Google ของคุณไว้ด้วย (เข้ารหัสแล้ว) เพื่อตรวจทุกชั่วโมงว่าบัญชีของคุณยังอยู่ในโดเมนนั้น เมื่อบัญชีถูกลบหรือถูกระงับ ฮับจะคืนโทเค็นให้ Google',
  'privacy.s2.title': 'ข้อมูลที่ออกจากเครื่องของคุณ',
  'privacy.s2.body': 'คอนเน็กเตอร์บนเครื่องของคุณส่งให้ฮับเพียงแพ็กเก็ตสถานะ (แพ็กเก็ต v1) ที่สร้างจากรายการฟิลด์ที่กำหนดไว้ตายตัวเท่านั้น\n' +
    '- สำหรับเอเจนต์แต่ละตัว (สูงสุด 32 ตัว): รหัส 16 ตัวอักษรที่แฮชจากเซสชันของเอเจนต์ รหัสของเอเจนต์แม่หากเป็นเอเจนต์ย่อย สถานะ (กำลังเริ่ม กำลังคิด ใช้เครื่องมือ กำลังพูด รอคุณ ว่าง เสร็จ ผิดพลาด) ชนิดเครื่องมือ (อ่าน แก้ไข เชลล์ ค้นหา เว็บ MCP เอเจนต์ย่อย อื่น ๆ) เหตุที่รอ (ขออนุญาต คำถาม รอป้อนข้อมูล) และชื่อแฝงของโปรเจกต์\n' +
    '- ชนิดเอเจนต์ที่กำลังทำงาน (claude, codex, opencode, gemini, antigravity) ลำดับแพ็กเก็ต เวอร์ชันคอนเน็กเตอร์ และค่าสุ่มที่เปลี่ยนทุกครั้งที่คอนเน็กเตอร์เริ่มทำงาน\n' +
    '- ตอนจับคู่เครื่อง: ระบบปฏิบัติการและเวอร์ชันคอนเน็กเตอร์ คอนเน็กเตอร์ไม่ส่งชื่อโฮสต์หรือชื่อเครื่อง ฮับจะตั้งชื่อให้เอง (เช่น "Mac 1") และคุณเปลี่ยนได้\n' +
    'ฮับไม่สนใจฟิลด์อื่นใดทั้งสิ้น และเช่นเดียวกับเว็บไซต์ทั่วไป ฮับและ Cloudflare จะเห็นที่อยู่ IP ของเครื่องเมื่อเครื่องเชื่อมต่อ',
  'privacy.s3.title': 'ข้อมูลที่ไม่เคยออกจากเครื่องของคุณ',
  'privacy.s3.body': 'พรอมต์ของคุณ คำตอบของเอเจนต์ อินพุตและผลลัพธ์ของเครื่องมือ ชื่อและพาธของไฟล์ ชื่อโปรเจกต์และรีโพ ชื่อโมเดล รหัสเซสชัน ชื่อโฮสต์ และอีเมลบนเครื่องของคุณ จะไม่ถูกส่งไปยังฮับ',
  'privacy.s4.title': 'ชื่อแฝงของโปรเจกต์และข้อจำกัด',
  'privacy.s4.body': 'เพื่อให้เอเจนต์ของโปรเจกต์เดียวกันอยู่ในโซนเดียวกันบนเกาะ คอนเน็กเตอร์จะนำชื่อรีโพ (ที่อยู่ origin ของ git หรือชื่อโฟลเดอร์หากไม่มี) ไปทำ HMAC-SHA256 ด้วยค่าลับของบัญชีคุณ แล้วส่งเพียง 16 ตัวอักษรแรก คนอื่นเห็นเพียงตัวอักษรของโซน (A, B, C…) ไม่เคยเห็นชื่อแฝง\n' +
    'ข้อจำกัด: ค่าลับนั้นฮับเป็นผู้สร้างและเก็บไว้ (เข้ารหัสด้วยกุญแจของฮับ) และส่งให้คอนเน็กเตอร์ตอนจับคู่เครื่อง ดังนั้นผู้ที่ควบคุมเซิร์ฟเวอร์ของฮับได้ เห็นชื่อแฝงในหน่วยความจำ และถอดค่าลับด้วยกุญแจของฮับได้ อาจลองแฮชชื่อรีโพสาธารณะเพื่อเดาว่าคุณทำโปรเจกต์ใดอยู่ ชื่อที่เป็นส่วนตัวหรือไม่ค่อยพบจะเดายากกว่ามาก หากต้องการความลับอย่างสมบูรณ์ ให้ใช้โหมด Local ซึ่งจะไม่ส่งอะไรออกไปเลย',
  'privacy.s5.title': 'ใครเห็นอะไร',
  'privacy.s5.body': '- ทุกคนที่เข้าสู่ระบบฮับ: ชื่อเกาะของคุณ เลย์เอาต์ (รวมข้อความบนป้าย) ออนไลน์อยู่หรือไม่ จำนวนเอเจนต์ที่กำลังทำงาน และของเอเจนต์แต่ละตัว: สถานะ ชนิดเครื่องมือ เอเจนต์แม่ และตัวอักษรของโซน ขณะที่เกาะเป็นส่วนตัว พวกเขาเห็นเพียงว่าเกาะเป็นส่วนตัว ไม่เห็นเอเจนต์\n' +
    '- เฉพาะคุณ: อีเมลของคุณ เครื่องของคุณและรายละเอียด ฉบับร่างเลย์เอาต์ และการแจ้งเตือนของคุณ\n' +
    '- แอดมินของฮับ (อีเมลที่อยู่ในการตั้งค่าของฮับ): อีเมลและเกาะของทุกคน จำนวนเครื่อง รายงานพร้อมหมายเหตุ และบันทึกการดูแลระบบพร้อมที่อยู่ IP แอดมินไม่เห็นพรอมต์หรือโปรเจกต์ของใคร เพราะฮับไม่มีข้อมูลเหล่านั้น\n' +
    '- เจ้าของเกาะที่ถูกรายงานจะไม่ได้รู้ว่าใครเป็นผู้รายงาน\n' +
    'หน้าเว็บของฮับไม่มีโฆษณา ไม่มีเครื่องมือวิเคราะห์หรือติดตาม',
  'privacy.s6.title': 'ระยะเวลาการเก็บ',
  'privacy.s6.body': '- {signin}\n' +
    '- เครื่องที่ไม่ส่งอะไรเลยเป็นเวลา {device} วันจะถูกยกเลิก และเครื่องที่ถูกยกเลิกจะถูกลบทิ้งหลังจากนั้น 30 วัน\n' +
    '- เกาะที่ไม่มีเครื่องใดส่งข้อมูลและเจ้าของไม่ได้เข้าฮับเป็นเวลา {idle} วัน จะถูกลบพร้อมบัญชี (รวมอีเมล) เกาะที่ไม่เคยจับคู่เครื่องและไม่เคยสร้างอะไรจะถูกลบเมื่อคุณไม่ได้เข้ามา 14 วัน หน้าของคุณจะแจ้งล่วงหน้า 7 วัน\n' +
    '- ที่อยู่ IP ตอนสร้างบัญชี: 30 วัน บันทึกการดูแลระบบ: 180 วัน โดยที่อยู่ IP ในบันทึกนั้น: 30 วัน\n' +
    '- รายงานที่จัดการแล้ว: 180 วัน การแจ้งเตือนที่อ่านแล้ว: 30 วัน ชื่อที่เกาะเลิกใช้จะถูกกันไว้ 7 วันเพื่อไม่ให้ใครแอบอ้าง\n' +
    '- สำเนาฐานข้อมูล: เก็บสำเนาล่าสุด 48 ชุด และลบชุดที่เก่ากว่าทุกครั้งที่ทำสำเนาใหม่ (ทำสำเนาทุกชั่วโมง และหลังเหตุการณ์ที่ระบุถัดไป จึงมักอยู่ราวสองวัน) สำเนาที่ทำก่อนอัปเดตฮับแต่ละครั้งเก็บไม่เกิน 30 วัน และการสำรองข้อมูลทุกคืนของเซิร์ฟเวอร์ (ซึ่งมีสำเนาเหล่านี้อยู่) เก็บ 14 วัน ภายในหนึ่งนาทีหลังการลบบัญชี ลบเกาะ ยกเลิกเครื่อง หรือระงับบัญชี ฮับจะขอให้ทำสำเนาใหม่\n' +
    '- บันทึกคำขอของฮับ: แต่ละบรรทัดมีเวลา เมธอด พาธ (ไม่มีคิวรีเลย) รหัสผลลัพธ์ ระยะเวลาประมวลผล และแท็ก 12 ตัวอักษรที่แฮชจากที่อยู่ IP ด้วยกุญแจที่สร้างใหม่ทุกครั้งที่ฮับเริ่มทำงานและอยู่ในหน่วยความจำเท่านั้น จึงไม่สามารถอ่านที่อยู่กลับได้ บันทึกจะหมุนเวียนตามขนาด (3 ไฟล์ ไฟล์ละ 10 MB)',
  'privacy.s6.session': 'เซสชันการเข้าสู่ระบบจะหมดอายุเมื่อไม่ได้ใช้ {session} วัน และอยู่ได้ไม่เกิน 180 วันนับจากที่เข้าสู่ระบบ',
  'privacy.s6.sessionRestricted': 'เซสชันการเข้าสู่ระบบจะหมดอายุ 7 วันหลังเข้าสู่ระบบ (24 ชั่วโมงหาก Google ไม่ได้ให้รีเฟรชโทเค็น)',
  'privacy.s7.title': 'การลบบัญชีและการตั้งเป็นส่วนตัว',
  'privacy.s7.body': '- หากต้องการลบบัญชี ให้เปิด "เกาะของฉัน" เลือก "ลบบัญชีของฉัน" แล้วพิมพ์ชื่อเกาะเพื่อยืนยัน เกาะ เลย์เอาต์ เครื่อง โทเค็น เซสชัน การแจ้งเตือน รายงานที่คุณส่ง และอีเมลของคุณจะถูกลบออกจากฐานข้อมูลทันที ภายใน 7 วันหลังจากนั้นบัญชี Google นั้นจะสมัครใหม่ไม่ได้ ระหว่างนั้นฮับเก็บไว้เพียงค่าแฮชของรหัสบัญชี Google ไม่เก็บอีเมล บันทึกการดูแลระบบยังคงเก็บบรรทัดที่เกี่ยวกับคุณ (มีแค่หมายเลขบัญชี ไม่มีอีเมล) จนหมดอายุที่ 180 วัน และสำเนาฐานข้อมูลเก่าจะหมดอายุตามข้อ 6\n' +
    '- หากต้องการตั้งเป็นส่วนตัว ให้เลือก "ตั้งเป็นส่วนตัว" ใน "เกาะของฉัน" หรือรันคำสั่ง terrarium private on บนเครื่อง ฮับยังรับแพ็กเก็ตเพื่อรู้ว่าเครื่องยังออนไลน์ แต่จะทิ้งเอเจนต์ทั้งหมด จึงไม่มีใครเห็นเอเจนต์ของคุณ\n' +
    '- หากต้องการตัดการเชื่อมต่อเครื่อง ให้เลือก "ยกเลิก" ข้างเครื่องนั้นใน "เกาะของฉัน" หรือรันคำสั่ง terrarium disconnect บนเครื่องนั้น',
  'privacy.s8.title': 'บุคคลที่สาม',
  'privacy.s8.body': '- Google สำหรับการเข้าสู่ระบบ ฮับอ่านรหัสบัญชี อีเมล และสถานะการยืนยันอีเมลจาก Google ส่วนชื่อที่ Google ส่งมาด้วย ฮับไม่ได้เก็บไว้\n' +
    '- Google Fonts: หน้าเว็บโหลดฟอนต์จากเซิร์ฟเวอร์ของ Google เบราว์เซอร์ของคุณจึงเชื่อมต่อกับ Google เมื่อเปิดหน้า\n' +
    '- Cloudflare: การเชื่อมต่อทั้งหมดไปยังฮับผ่าน Cloudflare (เข้ารหัสระหว่างทาง ป้องกันการโจมตี) Cloudflare จึงเห็นที่อยู่ IP ของคุณและที่อยู่หน้าที่คุณเปิด\n' +
    '- Open-Meteo: เฉพาะเมื่อคุณเปิดสภาพอากาศจริงและพิมพ์ชื่อเมือง เบราว์เซอร์ของคุณจะถาม open-meteo.com โดยตรง ฮับไม่เห็นชื่อเมือง',
  'privacy.google': 'ฮับขอสิทธิ์จาก Google เฉพาะขอบเขตสำหรับเข้าสู่ระบบ คือ openid, email และ profile และไม่อ่านข้อมูล Google อื่นใด ไม่ว่าจะเป็น Gmail, ไดรฟ์, รายชื่อติดต่อ หรือปฏิทินของคุณ ข้อมูลที่ได้รับจาก Google ใช้เพื่อให้คุณเข้าสู่ระบบและตัดสินว่าฮับนี้รับบัญชีของคุณหรือไม่เท่านั้น ไม่มีการขาย ไม่ใช้เพื่อโฆษณา และไม่ใช้ฝึกโมเดล AI การใช้และการโอนข้อมูลที่ได้รับจาก Google API ของ AI Terrarium เป็นไปตาม Google API Services User Data Policy รวมถึงข้อกำหนด Limited Use (การใช้งานแบบจำกัด) คุณถอนสิทธิ์เข้าถึงบัญชี Google ของฮับได้ทุกเมื่อที่ myaccount.google.com/permissions',
  'privacy.s9.title': 'คุกกี้และพื้นที่เก็บข้อมูลของเบราว์เซอร์',
  'privacy.s9.body': 'ฮับตั้งเฉพาะคุกกี้ของตัวเอง ไม่มีคุกกี้โฆษณาหรือติดตาม\n' +
    '- tr_sess: เซสชันการเข้าสู่ระบบของคุณ (สคริปต์อ่านไม่ได้)\n' +
    '- tr_login, tr_next, tr_consent: ใช้เฉพาะระหว่างเข้าสู่ระบบด้วย Google อยู่ได้ 10 นาที\n' +
    '- tr_flash: ข้อความแจ้งสั้น ๆ หลังส่งแบบฟอร์ม อยู่ได้ 60 วินาที\n' +
    '- tr_lang: ภาษาที่คุณเลือก อยู่ได้ 1 ปี\n' +
    'หน้าโลกยังเก็บการตั้งค่าบางอย่าง (ภาษา สภาพอากาศ คำแนะนำที่ปิดไปแล้ว…) ไว้ในพื้นที่เก็บข้อมูลของเบราว์เซอร์ด้วย ข้อมูลเหล่านี้ไม่ถูกส่งไปยังฮับ',
  'privacy.s10.title': 'ติดต่อ',
  'privacy.contactEmail': 'หากมีคำถามเกี่ยวกับข้อมูลของคุณหรือหน้าเหล่านี้ เขียนถึงผู้ดูแลฮับได้ที่',
  'privacy.contactIssues': 'หากมีคำถามเกี่ยวกับข้อมูลของคุณหรือหน้าเหล่านี้ ให้เปิด issue ในหน้า GitHub ของโปรเจกต์ อย่าใส่อีเมลหรือข้อมูลส่วนตัวอื่นไว้ที่นั่น หากต้องการลบข้อมูล ให้ลบบัญชีด้วยตัวเองตามข้อ 7 ของนโยบายความเป็นส่วนตัว',
  'terms.title': 'ข้อกำหนดการใช้งาน',
  'terms.intro': 'เมื่อเข้าสู่ระบบและใช้ AI Terrarium ถือว่าคุณยอมรับข้อกำหนดด้านล่าง ข้อกำหนดนี้ใช้ร่วมกับนโยบายความเป็นส่วนตัว',
  'terms.s1.title': 'ฮับคืออะไร',
  'terms.s1.body': 'AI Terrarium คือพื้นที่ส่วนรวม แต่ละบัญชีมีเกาะพิกเซลหนึ่งเกาะ เอเจนต์ AI เขียนโค้ดบนเครื่องของคุณจะปรากฏบนเกาะเป็นตัวละคร และทุกคนที่เข้าสู่ระบบดูเกาะของกันและกันได้ ฮับใช้ได้ฟรีและผู้ดูแลเป็นผู้เปิดให้บริการเอง',
  'terms.s2.title': 'บัญชีของคุณ',
  'terms.s2.body': '- คุณเข้าสู่ระบบด้วยบัญชี Google ที่ยืนยันอีเมลแล้วและฮับนี้รับ แต่ละบัญชีมีหนึ่งเกาะ\n' +
    '- เมื่อฮับเต็ม ผู้มาใหม่จะเข้ารายชื่อรอ เมื่อมีที่ว่าง ที่นั้นจะถูกกันไว้ให้คุณ 14 วัน\n' +
    '- ที่อยู่ IP หนึ่งสร้างบัญชีใหม่ได้ไม่เกิน 5 บัญชีต่อวัน\n' +
    '- คุณรับผิดชอบเครื่องที่คุณจับคู่และสิ่งที่เครื่องเหล่านั้นส่ง อนุมัติเฉพาะรหัสจับคู่ที่คุณเพิ่งสร้างเองเท่านั้น เกาะหนึ่งมีเครื่องได้ไม่เกิน 5 เครื่อง',
  'terms.s3.title': 'ชื่อเกาะและป้าย',
  'terms.s3.body': '- ชื่อยาว 3 ถึง 24 ตัวอักษร ใช้ตัวอักษรจากระบบเดียว ตัวเลข เว้นวรรค และ - . _\n' +
    '- ห้ามใช้คำหยาบ คำดูหมิ่น หรือถ้อยคำแสดงความเกลียดชัง และห้ามตั้งชื่อแอบอ้างเป็นฮับหรือแอดมิน ป้ายและข้อความทั้งหมดในเลย์เอาต์ใช้กฎเดียวกัน\n' +
    '- คุณเปลี่ยนชื่อเกาะได้วันละ 3 ครั้ง ชื่อที่คุณเลิกใช้จะถูกกันไว้ 7 วัน คนอื่นนำไปใช้ไม่ได้',
  'terms.s4.title': 'สิ่งที่ห้ามทำ',
  'terms.s4.body': '- แอบอ้างเป็นผู้อื่น เป็นฮับ หรือเป็นแอดมิน\n' +
    '- ใช้ชื่อ ป้าย หรือการรายงานเพื่อคุกคาม เผยแพร่ความเกลียดชัง หรือโพสต์เนื้อหาทางเพศ\n' +
    '- พยายามทำให้ฮับทำงานหนักเกินไป หลบเลี่ยงข้อจำกัด หาช่องโหว่ หรือเข้าถึงข้อมูลที่ไม่ใช่ของคุณ\n' +
    '- สร้างบัญชีจำนวนมาก หรือใช้โทเค็นของเครื่องทำอย่างอื่นนอกจากส่งสถานะของเครื่องนั้นเอง',
  'terms.s5.title': 'การดูแลเนื้อหา',
  'terms.s5.body': '- สมาชิกรายงานเกาะได้ แอดมินซ่อนเกาะ เปลี่ยนชื่อเกาะกลับเป็นชื่อเริ่มต้น ลบเกาะ และระงับบัญชีได้ ทุกการกระทำเหล่านี้ถูกบันทึกไว้\n' +
    '- หลังแอดมินลบเกาะของคุณ คุณจะได้เกาะเริ่มต้นใหม่เมื่อเข้ามาครั้งถัดไป การถูกระงับจะตัดการเชื่อมต่อเครื่องของคุณและทำให้เข้าสู่ระบบไม่ได้ การระงับยังคงอยู่แม้บัญชีถูกลบ และบัญชีที่ถูกระงับลบตัวเองไม่ได้',
  'terms.s6.title': 'เครื่องของคุณ',
  'terms.s6.body': '- ฮับเพียงรับสถานะจากเครื่องของคุณ ไม่สั่งรันคำสั่ง ไม่โหลดโค้ด และไม่เปลี่ยนการตั้งค่าบนเครื่องของคุณ\n' +
    '- โทเค็นของเครื่องจะหมดอายุเมื่อไม่ได้ใช้ {device} วัน และคุณยกเลิกเครื่องได้ทุกเมื่อ',
  'terms.s7.title': 'การออกจากฮับ',
  'terms.s7.body': '- คุณลบบัญชีได้ทุกเมื่อใน "เกาะของฉัน" บัญชี Google เดิมสมัครใหม่ได้หลังจาก 7 วัน\n' +
    '- เกาะและบัญชีที่ไม่มีความเคลื่อนไหว {idle} วันจะถูกลบ (ดูนโยบายความเป็นส่วนตัว)',
  'terms.s8.title': 'ไม่มีการรับประกัน',
  'terms.s8.body': 'ฮับให้บริการตามสภาพที่เป็นอยู่ โดยไม่มีการรับประกันใด ๆ ฮับอาจช้า หยุดทำงาน ถูกรีเซ็ต หรือปิดตัว และข้อมูลอาจสูญหาย (สำเนาเก็บไว้ตามที่นโยบายความเป็นส่วนตัวระบุเท่านั้น) ภายในขอบเขตที่กฎหมายอนุญาต ผู้ดูแลไม่รับผิดชอบต่อความเสียหายใด ๆ ที่เกิดจากการใช้ฮับ',
  'terms.s9.title': 'การเปลี่ยนแปลงและการติดต่อ',
  'terms.s9.body': 'ข้อกำหนดนี้อาจเปลี่ยนแปลงได้ วันที่ด้านบนของหน้าคือวันที่เปลี่ยนแปลงล่าสุด',
};

const TABLES = { vi, en, ja, ko, zh, es, th };

function pickLang(acceptLanguage) {
  const wanted = String(acceptLanguage || '').slice(0, 1000).split(',').map((part, i) => {
    const [tag, ...rest] = part.trim().split(';');
    const qm = rest.map((p) => /^\s*q=([0-9.]+)\s*$/i.exec(p)).find(Boolean);
    const q = qm ? Number(qm[1]) : 1;
    return { lang: tag.trim().toLowerCase().split('-')[0], q: Number.isFinite(q) ? q : 0, i };
  }).filter((w) => w.q > 0).sort((a, b) => b.q - a.q || a.i - b.i);
  const hit = wanted.find((w) => LANGS.includes(w.lang));
  return hit ? hit.lang : 'en';
}

const LANG_COOKIE = 'tr_lang';
const LANG_NAMES = { vi: 'Tiếng Việt', en: 'English', ja: '日本語', ko: '한국어', zh: '简体中文', es: 'Español', th: 'ไทย' };
// The cookie's value only when it is exactly one of LANGS (the first tr_lang in the header).
function cookieLang(header) {
  const m = /(?:^|;)\s*tr_lang=([^;]*)/.exec(String(header || '').slice(0, 8192));
  const v = m ? m[1].trim() : '';
  return LANGS.includes(v) ? v : null;
}
const langOf = (req) => {
  const h = req && req.headers ? req.headers : {};
  return cookieLang(h.cookie) || pickLang(h['accept-language']);
};

const has = (key) => Object.prototype.hasOwnProperty.call(en, key);

function t(lang, key, params) {
  const table = TABLES[lang] || en;
  const text = Object.prototype.hasOwnProperty.call(table, key) ? table[key] : has(key) ? en[key] : key;
  if (!params) return text;
  return text.replace(/\{([a-z]+)\}/g, (m, p) => (Object.prototype.hasOwnProperty.call(params, p) ? String(params[p]) : m));
}

const formats = new Map();
function formatDate(lang, ms, { time = false } = {}) {
  const locale = LOCALES[lang] || LOCALES.en;
  const id = locale + (time ? ':t' : '');
  if (!formats.has(id)) {
    // Vietnamese reads plain numbers ("15:30 24/12/2026"); the style presets give "24 thg 12, 2026".
    const numeric = { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' };
    formats.set(id, new Intl.DateTimeFormat(locale, lang === 'vi'
      ? (time ? { ...numeric, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : numeric)
      : time
        ? { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC', hour12: false }
        : { dateStyle: 'long', timeZone: 'UTC' }));
  }
  const out = formats.get(id).format(new Date(ms));
  return time ? out + ' UTC' : out;
}

// How long ago (or how soon) ms is from now, in words: "just now" (under a minute ago, or a few seconds ahead: a
// clock a little fast), "3 minutes ago", "2 hours ago", "yesterday", "4 days ago", then the date (30 days and more).
// The future rounds UP ("in 5 hours" for 4 h 1 min), so a retry time is never too early. Server pages carry no
// script, so this is the server clock's view; pages show the exact UTC time on hover.
const MIN_MS = 60_000;
const HOUR_MS = 60 * MIN_MS;
const DAY_MS = 24 * HOUR_MS;
const relFormats = new Map();
function relFormat(lang, numeric) {
  const id = lang + ':' + numeric;
  if (!relFormats.has(id)) relFormats.set(id, new Intl.RelativeTimeFormat(LOCALES[lang] || LOCALES.en, { numeric }));
  return relFormats.get(id);
}
function relTime(lang, ms, now) {
  const d = ms - now;
  if (d > -MIN_MS && d <= 5000) return t(lang, 'page.justNow');
  const words = (n, unit) => relFormat(lang, unit === 'day' ? 'auto' : 'always').format(n, unit);
  if (d < 0) {
    const a = -d;
    if (a < HOUR_MS) return words(-Math.floor(a / MIN_MS), 'minute');
    if (a < DAY_MS) return words(-Math.floor(a / HOUR_MS), 'hour');
    if (a < 30 * DAY_MS) return words(-Math.floor(a / DAY_MS), 'day');
    return formatDate(lang, ms);
  }
  const m = Math.ceil(d / MIN_MS);
  if (m < 60) return words(m, 'minute');
  const hr = Math.ceil(d / HOUR_MS);
  if (hr < 24) return words(hr, 'hour');
  const days = Math.ceil(d / DAY_MS);
  if (days < 30) return words(days, 'day');
  return formatDate(lang, ms);
}

module.exports = { LANGS, LANG_COOKIE, LANG_NAMES, TABLES, pickLang, langOf, t, has, formatDate, relTime };
