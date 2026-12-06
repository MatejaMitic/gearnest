import Foundation
import CryptoKit

private struct Envelope<T: Decodable>: Decodable { let now: Int; let data: T }
private struct ErrorEnvelope: Decodable { struct Payload: Decodable { let code: String; let message: String }; let error: Payload }
private struct EmptyResult: Codable, Sendable {}
private struct LoginBody: Encodable { let username: String; let password: String; let role: UserRole }
private struct ReservationBody: Encodable { let equipmentId: String; let start: Int; let end: Int; let rate: Int }
private struct ReturnBody: Encodable { let photos: [PhotoUpload] }
private struct IssueBody: Encodable {
    let equipmentId: String
    let rentalId: String?
    let description: String
    let photos: [PhotoUpload]
    enum CodingKeys: String, CodingKey { case equipmentId, rentalId, description, photos }
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(equipmentId, forKey: .equipmentId)
        if let rentalId { try container.encode(rentalId, forKey: .rentalId) } else { try container.encodeNil(forKey: .rentalId) }
        try container.encode(description, forKey: .description)
        try container.encode(photos, forKey: .photos)
    }
}
private struct ProfileBody: Encodable { let firstName: String; let lastName: String; let phone: String; let email: String }
private struct PasswordBody: Encodable { let oldPassword: String; let newPassword: String; let confirmation: String }

/// HTTP v1 client. All business mutations use a durable UUID key and resolve uncertain results.
public final class RentalAPI: @unchecked Sendable {
    public let baseURL: URL
    private let session: URLSession
    private let vault: SessionVault
    private let operationStore: OperationKeyStore
    private let encoder = JSONEncoder()
    private let decoder = JSONDecoder()
    private let lock = NSLock()
    private var identity: (username: String, role: UserRole)?
    private var token: String?
    private var activeOperationCounts: [String: Int] = [:]
    private var recentlyMissingOperationNamespaces: Set<String> = []

    public init(baseURL: URL, session: URLSession = .shared, vault: SessionVault = KeychainSessionVault(), operationStore: OperationKeyStore = KeychainOperationKeyStore()) throws {
        guard let scheme = baseURL.scheme?.lowercased(), ["http", "https"].contains(scheme), baseURL.host != nil else {
            throw RentalCoreError.invalid("Unesite ispravan lokalni HTTP ili HTTPS URL.")
        }
        self.baseURL = baseURL
        self.session = session
        self.vault = vault
        self.operationStore = operationStore
        self.encoder.outputFormatting = [.sortedKeys]
    }

    public func login(username: String, password: String, role: UserRole) async throws -> LoginResult {
        let result: LoginResult = try await request("POST", "/login", body: LoginBody(username: username, password: password, role: role), authorized: false)
        guard result.user.role == role else { throw RentalCoreError.invalid("Ovaj nalog nema ovlašćenje za mobilnu aplikaciju.") }
        try vault.save(token: result.token, host: baseURL.absoluteString, username: username, role: role)
        lock.withLock { identity = (username, role); token = result.token }
        return result
    }

    public func restore(username: String, role: UserRole) throws -> Bool {
        guard let saved = try vault.load(host: baseURL.absoluteString, username: username, role: role) else { return false }
        lock.withLock { identity = (username, role); token = saved }
        return true
    }

    public func clearLocalSession() {
        let old = lock.withLock { () -> (username: String, role: UserRole)? in let old = identity; identity = nil; token = nil; return old }
        if let old { try? vault.remove(host: baseURL.absoluteString, username: old.username, role: old.role) }
    }

    public func logout() async -> Bool {
        guard var request = try? makeRequest("POST", "/logout") else { clearLocalSession(); return true }
        request.httpBody = Data("{}".utf8)
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        clearLocalSession()
        do {
            let (_, response) = try await session.data(for: request)
            guard let http = response as? HTTPURLResponse else { return false }
            return (200..<300).contains(http.statusCode) || http.statusCode == 401
        } catch { return false }
    }

    public func me() async throws -> User { try await request("GET", "/me") }
    public func updateProfile(firstName: String, lastName: String, phone: String, email: String) async throws -> User {
        if let issue = RentalRules.validateProfile(firstName: firstName, lastName: lastName, phone: phone, email: email) { throw RentalCoreError.invalid(issue) }
        return try await mutate("profile", "PATCH", "/me", body: ProfileBody(firstName: firstName, lastName: lastName, phone: phone, email: email))
    }
    public func changePassword(old: String, new: String, confirmation: String) async throws {
        if let issue = RentalRules.validatePassword(old: old, new: new, confirmation: confirmation) { throw RentalCoreError.invalid(issue) }
        do {
            try await requestEmpty("POST", "/password", body: PasswordBody(oldPassword: old, newPassword: new, confirmation: confirmation))
        } catch let error as RentalCoreError {
            if case .uncertain = error {
                throw RentalCoreError.uncertain("Veza je prekinuta pri promeni lozinke. Proverite prijavu novom lozinkom.")
            }
            throw error
        } catch {
            throw RentalCoreError.uncertain("Promena lozinke nije potvrđena. Ponovo se prijavite sa starom ili novom lozinkom da utvrdite ishod.")
        }
    }
    public func equipment() async throws -> [Equipment] { try await request("GET", "/equipment") }
    public func equipment(id: String) async throws -> Equipment { try await request("GET", "/equipment/\(path(id))") }
    public func calendar(equipmentId: String, from: Int, to: Int) async throws -> EquipmentCalendar {
        try await request("GET", "/equipment/\(path(equipmentId))/calendar?from=\(from)&to=\(to)")
    }
    public func reservations() async throws -> [Reservation] { try await request("GET", "/reservations") }
    public func reserve(equipmentId: String, start: Int, end: Int, rate: Int) async throws -> Reservation {
        guard start < end, start % 60 == 0, end % 60 == 0 else { throw RentalCoreError.invalid("Izaberite ispravan termin sa početkom i završetkom na minutnoj granici.") }
        return try await mutate("reserve-\(equipmentId)-\(start)-\(end)", "POST", "/reservations", body: ReservationBody(equipmentId: equipmentId, start: start, end: end, rate: rate))
    }
    public func pickup(_ reservation: Reservation) async throws -> Rental {
        try await mutate("pickup-\(reservation.id)", "POST", "/reservations/\(path(reservation.id))/pickup", body: EmptyResult())
    }
    public func rentals() async throws -> [Rental] { try await request("GET", "/rentals") }
    public func rentalsSnapshot() async throws -> TimedValue<[Rental]> {
        let request = try makeRequest("GET", "/rentals")
        let (data, response) = try await session.data(for: request)
        try check(response: response, data: data)
        let envelope = try decoder.decode(Envelope<[Rental]>.self, from: data)
        return TimedValue(now: envelope.now, data: envelope.data)
    }
    public func returnRental(_ rental: Rental, photos: [PhotoUpload]) async throws -> Rental {
        guard (1...3).contains(photos.count) else { throw RentalCoreError.invalid("Vraćanju je potrebno priložiti od 1 do 3 fotografije kamerom.") }
        return try await mutate("return-\(rental.id)", "POST", "/rentals/\(path(rental.id))/return", body: ReturnBody(photos: photos))
    }
    public func notifications() async throws -> [Notice] { try await request("GET", "/notifications") }
    public func reportIssue(equipmentId: String, rentalId: String?, description: String, photos: [PhotoUpload]) async throws -> Issue {
        if let issue = RentalRules.validateIssue(description, photoCount: photos.count) { throw RentalCoreError.invalid(issue) }
        return try await mutate("issue-\(equipmentId)", "POST", "/issues", body: IssueBody(equipmentId: equipmentId, rentalId: rentalId, description: description.trimmingCharacters(in: .whitespacesAndNewlines), photos: photos))
    }
    public func photo(id: String) async throws -> Data {
        var request = try makeRequest("GET", "/photos/\(path(id))")
        request.setValue("image/jpeg, image/png", forHTTPHeaderField: "Accept")
        let (data, response) = try await session.data(for: request)
        try check(response: response, data: data)
        guard data.count <= 2 * 1_024 * 1_024 else { throw RentalCoreError.invalid("Fotografija premašuje dozvoljenu veličinu.") }
        return data
    }

    /// Checks durable idempotency keys left by an earlier launch. This only performs
    /// GET /operations/:key; it never replays a mutation or invents a new key.
    public func recoverPendingOperations() async throws -> [OperationRecoveryResult] {
        guard let current = lock.withLock({ identity }) else { return [] }
        let origin = keychainOrigin
        let eligible = try lock.withLock {
            try operationStore.pending(origin: origin, username: current.username, role: current.role)
                .filter { (activeOperationCounts[$0.namespace] ?? 0) == 0 && !recentlyMissingOperationNamespaces.contains($0.namespace) }
        }
        var results: [OperationRecoveryResult] = []
        for operation in eligible {
            do {
                try await checkOperation(operation.key)
                operationStore.remove(namespace: operation.namespace)
                _ = lock.withLock { recentlyMissingOperationNamespaces.remove(operation.namespace) }
                results.append(OperationRecoveryResult(operation: operation, state: .confirmed))
            } catch let error as RentalCoreError {
                if case .server(_, 404) = error {
                    // Keep the same key: a previously delayed POST may still arrive.
                    // Retry this GET after the next observed connection loss or app launch.
                    _ = lock.withLock { recentlyMissingOperationNamespaces.insert(operation.namespace) }
                    results.append(OperationRecoveryResult(operation: operation, state: .notRecorded))
                } else {
                    results.append(OperationRecoveryResult(operation: operation, state: .waitingForConnection))
                }
            } catch {
                results.append(OperationRecoveryResult(operation: operation, state: .waitingForConnection))
            }
        }
        return results
    }

    private func checkOperation(_ key: String) async throws {
        let request = try makeRequest("GET", "/operations/\(path(key))")
        let (data, response): (Data, URLResponse)
        do { (data, response) = try await session.data(for: request) }
        catch {
            lock.withLock { recentlyMissingOperationNamespaces.removeAll() }
            throw RentalCoreError.uncertain("Veza je prekinuta tokom provere ranije radnje.")
        }
        try check(response: response, data: data)
        guard let envelope = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              envelope["data"] != nil else {
            throw RentalCoreError.invalid("Odgovor provere operacije nije ispravan.")
        }
    }

    private func mutate<T: Decodable, B: Encodable & Sendable>(_ scope: String, _ method: String, _ route: String, body: B) async throws -> T {
        try await performMutation(scope, method, route, body: body)
    }
    private func mutateEmpty<B: Encodable & Sendable>(_ scope: String, _ method: String, _ route: String, body: B) async throws {
        let _: EmptyResult = try await performMutation(scope, method, route, body: body)
    }
    private func requestEmpty<B: Encodable & Sendable>(_ method: String, _ route: String, body: B) async throws {
        let _: EmptyResult = try await request(method, route, body: body)
    }
    private func performMutation<T: Decodable, B: Encodable & Sendable>(_ scope: String, _ method: String, _ route: String, body: B) async throws -> T {
        let bodyData = try encoder.encode(body)
        let fingerprint = SHA256.hash(data: Data(method.utf8) + Data(route.utf8) + bodyData).map { String(format: "%02x", $0) }.joined()
        let namespace = operationNamespace(scope: scope, fingerprint: fingerprint)
        lock.withLock {
            activeOperationCounts[namespace, default: 0] += 1
            _ = recentlyMissingOperationNamespaces.remove(namespace)
        }
        defer {
            lock.withLock {
                let remaining = (activeOperationCounts[namespace] ?? 1) - 1
                if remaining == 0 { _ = activeOperationCounts.removeValue(forKey: namespace) }
                else { activeOperationCounts[namespace] = remaining }
            }
        }
        let key = try operationStore.key(namespace: namespace)
        do {
            let value: T = try await request(method, route, body: body, idempotencyKey: key)
            operationStore.remove(namespace: namespace)
            return value
        } catch let error as RentalCoreError {
            if case .server(_, let status) = error, status < 500 { operationStore.remove(namespace: namespace); throw error }
            do {
                let found: T = try await request("GET", "/operations/\(path(key))")
                operationStore.remove(namespace: namespace)
                return found
            } catch let lookup as RentalCoreError {
                if case .server(_, 404) = lookup {
                    do {
                        let retried: T = try await request(method, route, body: body, idempotencyKey: key)
                        operationStore.remove(namespace: namespace)
                        return retried
                    } catch {
                        throw RentalCoreError.uncertain("Ishod nije potvrđen. Operacija \(key) ostaje sačuvana za proveru.")
                    }
                }
                throw RentalCoreError.uncertain("Ishod nije potvrđen. Operacija \(key) ostaje sačuvana za proveru.")
            } catch {
                throw RentalCoreError.uncertain("Ishod nije potvrđen. Operacija \(key) ostaje sačuvana za proveru.")
            }
        } catch {
            do {
                let found: T = try await request("GET", "/operations/\(path(key))")
                operationStore.remove(namespace: namespace)
                return found
            } catch {
                throw RentalCoreError.uncertain("Ishod nije potvrđen. Ponovite istu radnju kada veza bude dostupna.")
            }
        }
    }

    private func request<T: Decodable>(_ method: String, _ route: String, authorized: Bool = true) async throws -> T {
        try await request(method, route, body: Optional<EmptyResult>.none, authorized: authorized)
    }

    private func request<T: Decodable, B: Encodable & Sendable>(_ method: String, _ route: String, body: B? = nil, authorized: Bool = true, idempotencyKey: String? = nil) async throws -> T {
        var request = try makeRequest(method, route, authorized: authorized)
        if let body {
            request.httpBody = try encoder.encode(body)
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        if let idempotencyKey { request.setValue(idempotencyKey, forHTTPHeaderField: "Idempotency-Key") }
        let (data, response): (Data, URLResponse)
        do { (data, response) = try await session.data(for: request) }
        catch {
            lock.withLock { recentlyMissingOperationNamespaces.removeAll() }
            throw RentalCoreError.uncertain("Veza je prekinuta; proveravam da li je server sačuvao radnju.")
        }
        try check(response: response, data: data)
        do { return try decoder.decode(Envelope<T>.self, from: data).data }
        catch { throw RentalCoreError.invalid("Odgovor servera ne odgovara ugovoru aplikacije.") }
    }
    private func check(response: URLResponse, data: Data) throws {
        guard let http = response as? HTTPURLResponse else { throw RentalCoreError.uncertain("Server nije vratio HTTP odgovor.") }
        guard (200..<300).contains(http.statusCode) else {
            let message = (try? decoder.decode(ErrorEnvelope.self, from: data).error.message) ?? "Zahtev nije uspeo (\(http.statusCode))."
            if http.statusCode == 401 { clearLocalSession() }
            throw RentalCoreError.server(message, http.statusCode)
        }
    }
    private func makeRequest(_ method: String, _ route: String, authorized: Bool = true) throws -> URLRequest {
        guard let url = URL(string: "/api\(route)", relativeTo: baseURL)?.absoluteURL else { throw RentalCoreError.invalid("Neispravna adresa servisa.") }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.timeoutInterval = 20
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if authorized {
            let currentToken = lock.withLock { token }
            guard let currentToken else { throw RentalCoreError.sessionUnavailable }
            request.setValue("Bearer \(currentToken)", forHTTPHeaderField: "Authorization")
        }
        return request
    }
    private var keychainOrigin: String {
        let scheme = baseURL.scheme?.lowercased() ?? "http"
        let host = baseURL.host?.lowercased() ?? "localhost"
        let port = baseURL.port ?? (scheme == "https" ? 443 : 80)
        return "\(scheme)|\(host)|\(port)"
    }
    private func operationNamespace(scope: String, fingerprint: String) -> String {
        let current = lock.withLock { identity }
        return "\(keychainOrigin)|\(current?.role.rawValue ?? "user")|\(current?.username.lowercased() ?? "anonymous")|\(scope)|\(fingerprint)"
    }
    private func path(_ value: String) -> String { value.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? value }
}
