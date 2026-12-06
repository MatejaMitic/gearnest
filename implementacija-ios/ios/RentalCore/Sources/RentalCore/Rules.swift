import Foundation

public enum RentalRules {
    /// Pro-rata hourly pricing, rounded once to the nearest para (half up).
    public static func amount(rateParePerHour: Int, seconds: Int) -> Int {
        guard rateParePerHour > 0, seconds > 0 else { return 0 }
        var rate = Decimal(rateParePerHour)
        var duration = Decimal(seconds)
        var product = Decimal()
        guard NSDecimalMultiply(&product, &rate, &duration, .plain) == .noError else { return .max }
        var divisor = Decimal(3_600)
        var unrounded = Decimal()
        guard NSDecimalDivide(&unrounded, &product, &divisor, .plain) == .noError else { return .max }
        var rounded = Decimal()
        NSDecimalRound(&rounded, &unrounded, 0, .plain) // positive midpoint rounds half up
        guard rounded < Decimal(Int.max) else { return .max }
        return NSDecimalNumber(decimal: rounded).intValue
    }

    /// Half-open intervals: adjacent reservations are allowed.
    public static func overlaps(start: Int, end: Int, otherStart: Int, otherEnd: Int) -> Bool {
        start < otherEnd && otherStart < end
    }

    public static func available(start: Int, end: Int, slots: [TimeSlot]) -> Bool {
        start < end && !slots.contains { overlaps(start: start, end: end, otherStart: $0.start, otherEnd: $0.end) }
    }

    public static func pickupIsInWindow(now: Int, reservationStart: Int, reservationEnd: Int) -> Bool {
        now >= reservationStart - 3_600 && now < reservationEnd
    }

    public static func validateProfile(firstName: String, lastName: String, phone: String, email: String) -> String? {
        guard !firstName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              !lastName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return "Ime i prezime su obavezni." }
        let number = phone.trimmingCharacters(in: .whitespacesAndNewlines)
        guard number.range(of: #"^\+?[0-9][0-9 -]*[0-9]$"#, options: .regularExpression) != nil,
              (6...15).contains(number.filter(\.isNumber).count) else {
            return "Telefon mora imati 6 do 15 cifara, uz razmake, crtice ili početni +."
        }
        let address = email.trimmingCharacters(in: .whitespacesAndNewlines)
        guard address.range(of: #"^[^\s@]+@[^\s@]+\.[^\s@]+$"#, options: .regularExpression) != nil else {
            return "Unesite ispravnu email adresu."
        }
        return nil
    }

    public static func validatePassword(old: String, new: String, confirmation: String) -> String? {
        guard !old.isEmpty, !new.isEmpty, !confirmation.isEmpty else { return "Popunite sva tri polja za lozinku." }
        guard new.count >= 8 else { return "Nova lozinka mora imati najmanje 8 znakova." }
        guard new != old else { return "Nova lozinka mora da se razlikuje od postojeće." }
        guard new == confirmation else { return "Nove lozinke se ne podudaraju." }
        return nil
    }

    public static func validateIssue(_ description: String, photoCount: Int) -> String? {
        let value = description.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !value.isEmpty, value.count <= 500 else { return "Opis problema mora imati od 1 do 500 znakova." }
        guard (1...3).contains(photoCount) else { return "Dodajte od 1 do 3 fotografije." }
        return nil
    }
}
