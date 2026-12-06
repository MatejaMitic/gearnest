import Foundation

public enum UserRole: String, Codable, CaseIterable, Identifiable, Sendable {
    case user, admin
    public var id: String { rawValue }
    public var label: String { self == .user ? "Korisnik" : "Administrator" }
}

public struct User: Codable, Identifiable, Equatable, Sendable {
    public let id: String
    public let username: String
    public let role: UserRole
    public var firstName: String
    public var lastName: String
    public var phone: String
    public var email: String
    public var displayName: String { "\(firstName) \(lastName)" }
}

public struct Equipment: Codable, Identifiable, Equatable, Sendable {
    public let id: String
    public let code: String
    public var name: String
    public var type: String
    public var description: String
    public var rate: Int
    public var status: String
    public var photoId: String?
    public var version: Int
}

public struct TimeSlot: Codable, Identifiable, Equatable, Sendable {
    public let start: Int
    public let end: Int
    public let kind: String
    public var id: String { "\(start)-\(end)-\(kind)" }
}

public struct EquipmentCalendar: Codable, Equatable, Sendable {
    public let status: String
    public let overdue: Bool
    public let slots: [TimeSlot]
}

public struct Reservation: Codable, Identifiable, Equatable, Sendable {
    public let id: String
    public let equipmentId: String
    public let equipmentName: String
    public let start: Int
    public let end: Int
    public let rate: Int
    public var state: String
    public var reason: String?
    public var overdueBlocked: Bool
}

public struct Rental: Codable, Identifiable, Equatable, Sendable {
    public let id: String
    public let reservationId: String
    public let equipmentId: String
    public let equipmentName: String
    public let start: Int
    public let end: Int
    public let startedAt: Int
    public var endedAt: Int?
    public let rate: Int
    public var seconds: Int
    public var amount: Int
    public var overdue: Bool
    public var photoIds: [String]
}

public struct Notice: Codable, Identifiable, Equatable, Sendable {
    public let id: String
    public let rentalId: String
    public let equipmentName: String
    public let kind: String
    public let time: Int
    public let amount: Int?
}

public struct Issue: Codable, Identifiable, Equatable, Sendable {
    public let id: String
    public let equipmentId: String
    public let equipmentName: String
    public let rentalId: String?
    public let description: String
    public let photoIds: [String]
    public let time: Int
    public let state: String
}

public struct TimedValue<Value: Decodable & Sendable>: Sendable {
    public let now: Int
    public let data: Value
}

public struct LoginResult: Codable, Sendable {
    public let token: String
    public let user: User
}

public struct PhotoUpload: Codable, Sendable {
    public let mime: String
    public let base64: String
    public init(data: Data, mime: String = "image/jpeg") {
        if data.starts(with: [0x89, 0x50, 0x4E, 0x47]) { self.mime = "image/png" }
        else { self.mime = mime }
        self.base64 = data.base64EncodedString()
    }
}

public enum RentalCoreError: Error, LocalizedError, Sendable {
    case invalid(String)
    case server(String, Int)
    case uncertain(String)
    case sessionUnavailable

    public var errorDescription: String? {
        switch self {
        case .invalid(let message): message
        case .server(let message, _): message
        case .uncertain(let message): message
        case .sessionUnavailable: "Sesija više nije dostupna. Prijavite se ponovo."
        }
    }
}

public enum SerbianFormat {
    public static let locale = Locale(identifier: "sr_Latn_RS")
    public static let zone = TimeZone(identifier: "Europe/Belgrade")!

    public static func money(pare: Int) -> String {
        let formatter = NumberFormatter()
        formatter.locale = locale
        formatter.numberStyle = .currency
        formatter.currencyCode = "RSD"
        formatter.maximumFractionDigits = 2
        formatter.minimumFractionDigits = 2
        return formatter.string(from: NSNumber(value: Double(pare) / 100)) ?? "\(pare) para"
    }

    public static func date(_ seconds: Int, style: DateFormatter.Style = .medium, time: DateFormatter.Style = .short) -> String {
        let formatter = DateFormatter()
        formatter.locale = locale
        formatter.timeZone = zone
        formatter.dateStyle = style
        formatter.timeStyle = time
        return formatter.string(from: Date(timeIntervalSince1970: TimeInterval(seconds)))
    }
}
