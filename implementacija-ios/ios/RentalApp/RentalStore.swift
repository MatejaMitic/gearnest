import SwiftUI
import RentalCore

@MainActor
final class RentalStore: ObservableObject {
    @Published private(set) var api: RentalAPI?
    @Published private(set) var user: User?
    @Published private(set) var equipment: [Equipment] = []
    @Published private(set) var reservations: [Reservation] = []
    @Published private(set) var rentals: [Rental] = []
    @Published private(set) var notices: [Notice] = []
    @Published private(set) var serverNow = 0
    @Published private(set) var stale: String?
    @Published private(set) var operationRecoveryResults: [OperationRecoveryResult] = []
    @Published private(set) var busy = false
    @Published private(set) var restoring = false
    @Published var message: String?
    @Published var errorMessage: String?
    @Published private(set) var host = UserDefaults.standard.string(forKey: "rental.api.host") ?? "http://127.0.0.1:8766"
    private var snapshotUptime: TimeInterval = 0
    private var newestRefresh = UUID()

    var estimatedTime: Int {
        guard serverNow != 0, stale == nil else { return serverNow }
        return serverNow + Int(max(0, ProcessInfo.processInfo.systemUptime - snapshotUptime))
    }

    init() {
        guard let username = UserDefaults.standard.string(forKey: "rental.identity.username"),
              let url = URL(string: host), let client = try? RentalAPI(baseURL: url),
              (try? client.restore(username: username, role: .user)) == true else { return }
        api = client
        restoring = true
        Task {
            await refreshAll()
            restoring = false
            if user == nil, let stale { errorMessage = stale }
        }
    }

    func signIn(username: String, password: String, host: String) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        errorMessage = nil; message = nil
        do {
            let origin = host.trimmingCharacters(in: .whitespacesAndNewlines)
            guard let url = URL(string: origin) else { throw RentalCoreError.invalid("Proverite adresu servisa.") }
            let client = try RentalAPI(baseURL: url)
            let result = try await client.login(username: username.trimmingCharacters(in: .whitespacesAndNewlines), password: password, role: .user)
            reset()
            self.host = origin
            UserDefaults.standard.set(origin, forKey: "rental.api.host")
            UserDefaults.standard.set(result.user.username, forKey: "rental.identity.username")
            api = client; user = result.user
            await refreshAll()
        } catch { errorMessage = error.localizedDescription }
    }

    func signOut() async {
        let old = api
        reset()
        guard let old else { return }
        let confirmed = await old.logout()
        if api == nil {
            message = confirmed ? "Odjavili ste se." : "Lokalni pristup je zatvoren. Server nije potvrdio odjavu."
        }
    }

    func refreshAll() async {
        guard let client = api else { return }
        let generation = UUID()
        newestRefresh = generation
        do {
            async let catalog = client.equipment()
            async let own = client.reservations()
            async let charges = client.rentalsSnapshot()
            async let news = client.notifications()
            async let profile = client.me()
            let snapshot = try await (catalog, own, charges, news, profile)
            guard api === client, newestRefresh == generation, !Task.isCancelled else { return }
            equipment = snapshot.0; reservations = snapshot.1; rentals = snapshot.2.data
            notices = snapshot.3; user = snapshot.4
            serverNow = snapshot.2.now; snapshotUptime = ProcessInfo.processInfo.systemUptime
            stale = nil
            let recovered = try await client.recoverPendingOperations()
            guard api === client, newestRefresh == generation, !Task.isCancelled else { return }
            for result in recovered {
                if let index = operationRecoveryResults.firstIndex(where: { $0.id == result.id }) {
                    operationRecoveryResults[index] = result
                } else {
                    operationRecoveryResults.append(result)
                }
            }
            if recovered.contains(where: { $0.state == .confirmed }) {
                await refreshAll()
            }
        } catch {
            guard api === client, newestRefresh == generation, !Task.isCancelled else { return }
            if expired(error) { reset(); errorMessage = "Sesija je istekla. Prijavite se ponovo." }
            else { stale = "Veza sa servisom nije potvrđena. " + error.localizedDescription }
        }
    }

    func saveProfile(_ first: String, _ last: String, _ phone: String, _ email: String) async {
        await change { client in
            _ = try await client.updateProfile(firstName: first, lastName: last, phone: phone, email: email)
            return "Lični podaci su sačuvani."
        }
    }

    func changePassword(_ old: String, _ new: String, _ confirm: String) async {
        await change { client in
            try await client.changePassword(old: old, new: new, confirmation: confirm)
            return "Lozinka je promenjena."
        }
    }

    func reserve(_ item: Equipment, start: Date, end: Date, calendar: EquipmentCalendar) async {
        let s = Int(start.timeIntervalSince1970) / 60 * 60
        let e = Int(end.timeIntervalSince1970) / 60 * 60
        guard calendar.status == "ready", !calendar.overdue,
              RentalRules.available(start: s, end: e, slots: calendar.slots) else {
            errorMessage = "Izaberite slobodan termin i proverite vreme završetka."; return
        }
        await change { client in
            let r = try await client.reserve(equipmentId: item.id, start: s, end: e, rate: item.rate)
            return "Termin je rezervisan za \(SerbianFormat.date(r.start))."
        }
    }

    func pickup(_ reservation: Reservation) async {
        await change { client in
            let rental = try await client.pickup(reservation)
            return "Preuzimanje je evidentirano u \(SerbianFormat.date(rental.startedAt))."
        }
    }

    func returnRental(_ rental: Rental, photos: [PhotoUpload]) async {
        await change { client in
            let saved = try await client.returnRental(rental, photos: photos)
            return "Vraćanje je sačuvano. Konačan iznos je \(SerbianFormat.money(pare: saved.amount))."
        }
    }

    func report(_ item: Equipment, rentalId: String?, description: String, photos: [PhotoUpload]) async {
        await change { client in
            let issue = try await client.reportIssue(equipmentId: item.id, rentalId: rentalId, description: description, photos: photos)
            return "Prijava je sačuvana pod oznakom \(issue.id)."
        }
    }

    func dismissOperationRecovery(_ id: String) {
        operationRecoveryResults.removeAll { $0.id == id }
    }

    func photo(_ id: String) async throws -> Data {
        guard let client = api else { throw RentalCoreError.sessionUnavailable }
        return try await client.photo(id: id)
    }

    private func change(_ action: (RentalAPI) async throws -> String) async {
        guard let client = api, !busy else { return }
        busy = true
        defer { busy = false }
        errorMessage = nil; message = nil
        do {
            let confirmation = try await action(client)
            guard api === client else { return }
            await refreshAll()
            if api === client { message = confirmation }
        } catch {
            guard api === client else { return }
            if expired(error) { reset() }
            else { await refreshAll() }
            errorMessage = error.localizedDescription
        }
    }

    private func expired(_ error: Error) -> Bool {
        guard let reason = error as? RentalCoreError else { return false }
        switch reason {
        case .server(_, 401), .sessionUnavailable: return true
        default: return false
        }
    }

    private func reset() {
        api = nil; user = nil; equipment = []; reservations = []; rentals = []; notices = []
        serverNow = 0; snapshotUptime = 0; stale = nil; operationRecoveryResults = []; message = nil; errorMessage = nil
        newestRefresh = UUID()
        UserDefaults.standard.removeObject(forKey: "rental.identity.username")
    }
}
