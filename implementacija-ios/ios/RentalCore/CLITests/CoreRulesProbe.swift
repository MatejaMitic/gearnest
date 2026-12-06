import Foundation

@main
struct CoreRulesProbe {
    static func main() {
        expect(RentalRules.amount(rateParePerHour: 12_000, seconds: 0) == 0, "nula sekundi")
        expect(RentalRules.amount(rateParePerHour: 12_000, seconds: 1) == 3, "jedna sekunda i obračun u parama")
        expect(RentalRules.amount(rateParePerHour: 12_000, seconds: 3_599) == 11_997, "3599 sekundi")
        expect(RentalRules.amount(rateParePerHour: 12_000, seconds: 3_600) == 12_000, "jedan sat")
        expect(RentalRules.amount(rateParePerHour: 12_000, seconds: 3_601) == 12_003, "3601 sekunda")
        expect(RentalRules.amount(rateParePerHour: 1_800, seconds: 1) == 1, "pola pare zaokružuje naviše")
        expect(RentalRules.amount(rateParePerHour: Int.max, seconds: Int.max) == Int.max, "zaštita od prekoračenja")
        expect(!RentalRules.overlaps(start: 0, end: 60, otherStart: 60, otherEnd: 120), "dodirivanje intervala")
        expect(RentalRules.overlaps(start: 59, end: 61, otherStart: 60, otherEnd: 120), "preklapanje intervala")
        expect(RentalRules.pickupIsInWindow(now: 3_600, reservationStart: 7_200, reservationEnd: 10_800), "tačno S−3600")
        expect(!RentalRules.pickupIsInWindow(now: 10_800, reservationStart: 7_200, reservationEnd: 10_800), "tačno E")
        expect(RentalRules.validateIssue("Opis", photoCount: 1) == nil, "ispravan opis problema")
        expect(RentalRules.validateIssue("   ", photoCount: 1) != nil, "opis samo od razmaka")
        expect(RentalRules.validateIssue("Opis", photoCount: 0) != nil, "nedostaje dokaz")
        print("RentalCore CLI probe: svi obračuni, intervali, granice preuzimanja i prijava su prošli.")
    }

    private static func expect(_ condition: Bool, _ check: String) {
        guard condition else { fatalError("Neuspešna provera: \(check)") }
    }
}
