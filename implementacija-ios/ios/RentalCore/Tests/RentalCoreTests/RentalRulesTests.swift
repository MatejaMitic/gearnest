import Testing
@testable import RentalCore

struct RentalRulesTests {
    @Test
    func testProportionalPricesAndHalfParaRounding() {
        #expect(RentalRules.amount(rateParePerHour: 12_000, seconds: 0) == 0)
        #expect(RentalRules.amount(rateParePerHour: 12_000, seconds: 1) == 3)
        #expect(RentalRules.amount(rateParePerHour: 12_000, seconds: 3_599) == 11997)
        #expect(RentalRules.amount(rateParePerHour: 12_000, seconds: 3_600) == 12000)
        #expect(RentalRules.amount(rateParePerHour: 12_000, seconds: 3_601) == 12003)
        #expect(RentalRules.amount(rateParePerHour: 1_800, seconds: 1) == 1)
    }

    @Test
    func testHalfOpenIntervalsPermitTouchingEdges() {
        #expect(!RentalRules.overlaps(start: 600, end: 660, otherStart: 660, otherEnd: 720))
        #expect(!RentalRules.overlaps(start: 660, end: 720, otherStart: 600, otherEnd: 660))
        #expect(RentalRules.overlaps(start: 659, end: 721, otherStart: 600, otherEnd: 660))
        #expect(RentalRules.available(start: 600, end: 720, slots: [TimeSlot(start: 720, end: 900, kind: "reserved")]))
    }

    @Test
    func testPickupWindowIncludesMinusOneHourButExcludesEnd() {
        #expect(RentalRules.pickupIsInWindow(now: 3_600, reservationStart: 7_200, reservationEnd: 10_800))
        #expect(RentalRules.pickupIsInWindow(now: 7_199, reservationStart: 7_200, reservationEnd: 10_800))
        #expect(!RentalRules.pickupIsInWindow(now: 10_800, reservationStart: 7_200, reservationEnd: 10_800))
    }

    @Test
    func testProfileAndPasswordValidation() {
        #expect(RentalRules.validateProfile(firstName: "Ana", lastName: "Jović", phone: "+381 64-123456", email: "ana@example.rs") == nil)
        #expect(RentalRules.validateProfile(firstName: "Ana", lastName: "Jović", phone: "12345", email: "ana@example.rs") != nil)
        #expect(RentalRules.validateProfile(firstName: "Ana", lastName: "Jović", phone: "064 123 456", email: "ana@example") != nil)
        #expect(RentalRules.validatePassword(old: "stara123", new: "nova1234", confirmation: "nova1234") == nil)
        #expect(RentalRules.validatePassword(old: "stara123", new: "kratko", confirmation: "kratko") != nil)
        #expect(RentalRules.validatePassword(old: "istoisto", new: "istoisto", confirmation: "istoisto") != nil)
    }

    @Test
    func testIssueValidationAndPhotoCount() {
        #expect(RentalRules.validateIssue("Oštećen je kabl", photoCount: 1) == nil)
        #expect(RentalRules.validateIssue("   ", photoCount: 1) != nil)
        #expect(RentalRules.validateIssue(String(repeating: "x", count: 501), photoCount: 1) != nil)
        #expect(RentalRules.validateIssue("Opis", photoCount: 0) != nil)
    }
}
