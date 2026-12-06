import Foundation

// Komandna provera koristi produkcijski RentalAPI. Nalozi i ključevi ove
// izolovane probe žive samo u procesu i ne menjaju Keychain na Mac-u.
final class TestKeys: SessionVault, OperationKeyStore, @unchecked Sendable {
    private let lock = NSLock()
    private var values: [String: String] = [:]
    func load(host: String, username: String, role: UserRole) throws -> String? {
        lock.withLock { values["\(host)|\(username)|\(role)"] }
    }
    func save(token: String, host: String, username: String, role: UserRole) throws {
        lock.withLock { values["\(host)|\(username)|\(role)"] = token }
    }
    func remove(host: String, username: String, role: UserRole) throws {
        remove(namespace: "\(host)|\(username)|\(role)")
    }
    func key(namespace: String) throws -> String {
        lock.withLock {
            if let existing = values[namespace] { return existing }
            let value = UUID().uuidString
            values[namespace] = value
            return value
        }
    }
    func remove(namespace: String) { lock.withLock { values[namespace] = nil } }
    func pending(origin: String, username: String, role: UserRole) throws -> [PendingOperation] {
        let prefix = "\(origin)|\(role.rawValue)|\(username.lowercased())|"
        return lock.withLock {
            values.compactMap { namespace, key in
                guard namespace.hasPrefix(prefix) else { return nil }
                let scope = namespace.split(separator: "|", omittingEmptySubsequences: false).dropFirst(5).first.map(String.init) ?? "radnja"
                let action: String
                if scope.hasPrefix("reserve-") { action = "Rezervacija termina" }
                else if scope.hasPrefix("pickup-") { action = "Preuzimanje opreme" }
                else if scope.hasPrefix("return-") { action = "Vraćanje opreme" }
                else if scope.hasPrefix("issue-") { action = "Prijava problema" }
                else if scope == "profile" { action = "Izmena profila" }
                else { action = "Potvrda radnje" }
                return PendingOperation(key: key, namespace: namespace, action: action, createdAt: 0)
            }.sorted { $0.namespace < $1.namespace }
        }
    }
}

struct VerificationFailed: Error { let detail: String }
func check(_ condition: Bool, _ detail: String) throws {
    if !condition { throw VerificationFailed(detail: detail) }
}

@main
struct Probe {
    static func main() async {
        do { try await run() }
        catch {
            FileHandle.standardError.write(Data("Swift provera nije uspela. \(error)\n".utf8))
            exit(1)
        }
    }

    static func run() async throws {
        let args = CommandLine.arguments
        guard args.count == 3, let url = URL(string: args[1]) else { throw VerificationFailed(detail: "Potrebni su URL i putanja do test slike.") }
        let keys = TestKeys()
        let api = try RentalAPI(baseURL: url, session: URLSession(configuration: .ephemeral), vault: keys, operationStore: keys)
        let login = try await api.login(username: "ana", password: "Demo1234!", role: .user)
        try check(login.user.username == "ana", "Prijava")
        let me = try await api.me()
        let changed = try await api.updateProfile(firstName: me.firstName, lastName: me.lastName, phone: me.phone, email: "proba@example.org")
        try check(changed.email == "proba@example.org", "Profil")
        let items = try await api.equipment()
        guard let item = items.first, let image = item.photoId else { throw VerificationFailed(detail: "Katalog") }
        let imageData = try await api.photo(id: image)
        try check(!imageData.isEmpty, "Kataloška slika")
        let now = Int(Date().timeIntervalSince1970)
        let start = ((now+180)/60)*60, end = start+3600
        let agenda = try await api.calendar(equipmentId: item.id, from: now, to: end+3600)
        try check(agenda.status == "ready", "Status")
        let bytes = try Data(contentsOf: URL(fileURLWithPath: args[2]))
        let photos = [PhotoUpload(data: bytes)]
        let issue = try await api.reportIssue(equipmentId: item.id, rentalId: nil, description: "Proba pre preuzimanja", photos: photos)
        try check(issue.rentalId == nil && issue.state == "new", "Prijava bez iznajmljivanja")
        let reservation = try await api.reserve(equipmentId: item.id, start: start, end: end, rate: item.rate)
        let reservations = try await api.reservations()
        try check(reservations.contains { $0.id == reservation.id }, "Sopstvena rezervacija")
        let rental = try await api.pickup(reservation)
        let active = try await api.rentals()
        try check(active.contains { $0.id == rental.id && $0.endedAt == nil }, "Preuzimanje")
        let linked = try await api.reportIssue(equipmentId: item.id, rentalId: rental.id, description: "Povezana prijava", photos: photos)
        try check(linked.rentalId == rental.id, "Veza sa iznajmljivanjem")
        let done = try await api.returnRental(rental, photos: photos)
        guard let id = done.photoIds.first else { throw VerificationFailed(detail: "Nedostaje dokaz") }
        let stored = try await api.photo(id: id)
        try check(done.endedAt != nil && stored == bytes, "Povratak i isti bajtovi")
        let notices = try await api.notifications()
        try check(notices.filter { $0.rentalId == rental.id }.count == 2, "Dva obaveštenja")
        try await api.changePassword(old: "Demo1234!", new: "NovaSifra123", confirmation: "NovaSifra123")
        try check(await api.logout(), "Odjava")
        _ = try await api.login(username: "ana", password: "NovaSifra123", role: .user)
        let history = try await api.rentals()
        try check(history.contains { $0.id == done.id && $0.amount == done.amount }, "Istorija nakon nove prijave")
        print(done.id)
    }
}
