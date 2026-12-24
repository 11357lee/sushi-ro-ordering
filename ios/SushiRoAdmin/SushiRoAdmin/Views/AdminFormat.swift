import SwiftUI

enum AdminFormat {
    private static let time: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_CA")
        f.timeZone = TimeZone(identifier: "America/Toronto")
        f.dateFormat = "h:mm a"
        return f
    }()

    private static let dayKey: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone(identifier: "America/Toronto")
        f.dateFormat = "yyyy-MM-dd"
        return f
    }()

    static func time(_ iso: String?) -> String {
        guard let iso, let date = ISO8601DateFormatter.parse(iso) else { return "—" }
        return time.string(from: date)
    }

    static func money(_ value: Double?) -> String {
        guard let value else { return "$0.00" }
        return String(format: "$%.2f", value)
    }

    static func phoneDisplay(_ raw: String?) -> String {
        guard let raw else { return "" }
        let digits = raw.filter(\.isNumber)
        guard digits.count == 10 else { return raw }
        let a = digits.prefix(3)
        let b = digits.dropFirst(3).prefix(3)
        let c = digits.suffix(4)
        return "(\(a)) \(b)-\(c)"
    }

    static func displayName(_ text: String?) -> String? {
        guard let text, !text.isEmpty else { return nil }
        return titled(text)
    }

    static func displayName(_ text: String) -> String {
        titled(text)
    }

    private static func titled(_ text: String) -> String {
        text
            .split(whereSeparator: \.isWhitespace)
            .map { word -> String in
                let value = String(word)
                if value.contains("'") {
                    let parts = value.split(separator: "'", omittingEmptySubsequences: false)
                    return parts.enumerated().map { index, part in
                        let p = String(part)
                        guard !p.isEmpty else { return p }
                        if index == 0 {
                            return p.prefix(1).uppercased() + p.dropFirst().lowercased()
                        }
                        return p.lowercased()
                    }.joined(separator: "'")
                }
                guard let first = value.first else { return value }
                return String(first).uppercased() + value.dropFirst().lowercased()
            }
            .joined(separator: " ")
    }

    /// Capitalized item title with redundant (GF) removed — GF shows as a badge.
    static func menuItemName(_ text: String) -> String {
        displayName(text)
            .replacingOccurrences(
                of: #"\s*\(\s*gf\s*\)"#,
                with: "",
                options: [.regularExpression, .caseInsensitive]
            )
            .replacingOccurrences(of: #"\s{2,}"#, with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespaces)
    }

    static func optionLabel(_ text: String) -> String {
        var short = text.split(whereSeparator: { "—–".contains($0) }).first.map(String.init) ?? text
        if let dash = short.range(of: " - ") {
            short = String(short[..<dash.lowerBound])
        }
        short = short.replacingOccurrences(
            of: #"\s*\([^)]*\)\s*"#,
            with: " ",
            options: .regularExpression
        )
        // Match web toAdminOptionLabel: drop "with …" tails (cutlet sauces, etc.)
        if let range = short.range(of: #"\s+with\s+.+$"#, options: [.regularExpression, .caseInsensitive]) {
            short.removeSubrange(range)
        }
        return displayName(short.trimmingCharacters(in: .whitespaces))
    }

    private static let bentoMeatNames: Set<String> = [
        "chicken teriyaki",
        "beef teriyaki",
        "salmon teriyaki",
        "shrimp teriyaki",
        "chicken cutlet with spicy sauce",
        "pork cutlet with spicy sauce",
        "fish cutlet with spicy sauce",
        "chicken cutlet",
        "pork cutlet",
        "fish cutlet",
        "unagi",
        "grilled mackerel",
    ]

    private static let bentoSideNames: Set<String> = [
        "maki (3 california and 3 bbq salmon)",
        "tempura (3 vegetables and 1 shrimp)",
        "vegetable gyoza",
        "vegetable spring roll",
        "maki (6 cucumber-avocado)",
        "vegetable tempura",
    ]

    private static func optionNameKey(_ name: String) -> String {
        name.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    }

    /// Bento Box + Chicken cutlet + Maki → ("Chicken Cutlet Bento Box", "Maki")
    static func orderItemParts(name: String, options: [AdminSelectedOption]) -> (title: String, optionSummary: String) {
        let normalized = name.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()

        if normalized == "bento box" {
            let meat = options.first {
                let key = optionNameKey($0.name)
                return bentoMeatNames.contains(key) || key.contains("cutlet")
            }
            let side = options.first { bentoSideNames.contains(optionNameKey($0.name)) }
            let rest = options.filter { $0.name != meat?.name && $0.name != side?.name }
            let meatLabel = meat.map { optionLabel($0.name) } ?? ""
            let title = meatLabel.isEmpty ? menuItemName(name) : "\(meatLabel) Bento Box"
            let summary = ([side].compactMap { $0 } + rest)
                .map { optionLabel($0.name) }
                .filter { !$0.isEmpty }
                .joined(separator: ", ")
            return (title, summary)
        }

        if normalized.contains("veggie bento") {
            let side = options.first { bentoSideNames.contains(optionNameKey($0.name)) }
            let rest = options.filter { $0.name != side?.name }
            let summary = ([side].compactMap { $0 } + rest)
                .map { optionLabel($0.name) }
                .filter { !$0.isEmpty }
                .joined(separator: ", ")
            return (menuItemName(name), summary)
        }

        let summary = options
            .map { optionLabel($0.name) }
            .filter { !$0.isEmpty }
            .joined(separator: ", ")
        return (menuItemName(name), summary)
    }

    static func dayString(_ date: Date) -> String {
        dayKey.string(from: date)
    }

    static func dateTime(_ iso: String?) -> String {
        guard let iso, let date = ISO8601DateFormatter.parse(iso) else { return "—" }
        return dateTimeFormatter.string(from: date)
    }

    static func isWithinBusinessHours(_ now: Date = Date()) -> Bool {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "America/Toronto") ?? .current
        let weekday = calendar.component(.weekday, from: now)
        let minutes = calendar.component(.hour, from: now) * 60 + calendar.component(.minute, from: now)
        // Sunday = 1. Sunday opens 12:00; other days 11:30. Close 21:00.
        let openMinutes = weekday == 1 ? 12 * 60 : 11 * 60 + 30
        let closeMinutes = 21 * 60
        return minutes >= openMinutes && minutes < closeMinutes
    }

    /// Online ordering closes at 8:45 PM and reopens at 6:00 AM Toronto time.
    static func isOrderingDisabled(_ now: Date = Date()) -> Bool {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "America/Toronto") ?? .current
        let minutes = calendar.component(.hour, from: now) * 60 + calendar.component(.minute, from: now)
        return minutes >= (20 * 60 + 45) || minutes < (6 * 60)
    }

    static func isServiceOpenForDisplay(_ now: Date = Date()) -> Bool {
        isWithinBusinessHours(now) && !isOrderingDisabled(now)
    }

    private static let dateTimeFormatter: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_CA")
        f.timeZone = TimeZone(identifier: "America/Toronto")
        f.dateFormat = "MMM d, h:mm a"
        return f
    }()

    static func parseDay(_ value: String) -> Date? {
        dayKey.date(from: value)
    }
}

enum AdminColors {
    /// Strong violet so GF rows read clearly on iPad (not grey-ish).
    static let gfFill = Color(red: 0.42, green: 0.12, blue: 0.78).opacity(0.22)
    static let gfStroke = Color(red: 0.40, green: 0.08, blue: 0.72)
    static let gfBadge = Color(red: 0.38, green: 0.05, blue: 0.68)
    static let regularFill = Color(uiColor: .secondarySystemBackground)

    /// Soft waiting-time button fills (portrait kitchen UI).
    static let waitShort = Color(red: 0.45, green: 0.52, blue: 0.40) // muted olive — 15m
    static let waitMedium = Color(red: 0.62, green: 0.55, blue: 0.42) // muted taupe — 30m
    static let waitLong = Color(red: 0.50, green: 0.43, blue: 0.38) // muted brown-gray — 1h/2h

    static let reviewFill = Color(red: 0.90, green: 0.88, blue: 0.84)
    static let reviewText = Color(red: 0.35, green: 0.32, blue: 0.28)
    static let chipFill = Color(red: 0.92, green: 0.91, blue: 0.89)
    static let chipText = Color(red: 0.32, green: 0.30, blue: 0.28)
    /// Distinct option/side color so kitchen can separate extras from item names.
    static let optionText = Color(red: 0.02, green: 0.42, blue: 0.72)
    static let acceptFill = Color(red: 0.45, green: 0.52, blue: 0.40)
    static let rejectFill = Color(red: 0.50, green: 0.43, blue: 0.38)
}
