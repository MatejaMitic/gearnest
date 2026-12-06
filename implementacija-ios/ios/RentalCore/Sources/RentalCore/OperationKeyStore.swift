import Foundation
import CryptoKit
#if canImport(Security)
import Security
#endif

public struct PendingOperation: Codable, Equatable, Identifiable, Sendable {
    public let key: String
    public let namespace: String
    public let action: String
    public let createdAt: Int
    public var id: String { key }

    public init(key: String, namespace: String, action: String, createdAt: Int) {
        self.key = key
        self.namespace = namespace
        self.action = action
        self.createdAt = createdAt
    }
}

public enum OperationRecoveryState: String, Codable, Sendable {
    case confirmed
    case notRecorded
    case waitingForConnection
}

public struct OperationRecoveryResult: Equatable, Identifiable, Sendable {
    public let operation: PendingOperation
    public let state: OperationRecoveryState
    public var id: String { operation.id }

    public init(operation: PendingOperation, state: OperationRecoveryState) {
        self.operation = operation
        self.state = state
    }

    public var message: String {
        switch state {
        case .confirmed: "\(operation.action): server je potvrdio da je radnja evidentirana."
        case .notRecorded: "\(operation.action): zapis još nije pronađen. Sačuvan je isti identifikator; provera će se ponoviti posle prekida veze ili sledećeg pokretanja."
        case .waitingForConnection: "\(operation.action): ishod još nije potvrđen; provera će se ponoviti kada veza bude dostupna."
        }
    }
}

public protocol OperationKeyStore: Sendable {
    func key(namespace: String) throws -> String
    func remove(namespace: String)
    func pending(origin: String, username: String, role: UserRole) throws -> [PendingOperation]
}

/// Keychain accounts are short SHA-256 digests. The secret value stores the original
/// namespace and action so a later launch can find and resolve only this identity's keys.
public struct KeychainOperationKeyStore: OperationKeyStore {
    private static let service = "edu.etf.pki.rental.operation"
    public init() {}

    public func key(namespace: String) throws -> String {
        #if canImport(Security)
        let digestAccount = account(for: namespace)
        if let record = try load(account: digestAccount), record.namespace == namespace { return record.key }
        // Migrate keys written by older builds, which used the full namespace as the account.
        if let legacy = try loadLegacy(namespace: namespace) {
            let record = makeRecord(namespace: namespace, key: legacy)
            do { try store(record, account: digestAccount) }
            catch {
                guard let winner = try load(account: digestAccount), winner.namespace == namespace else { throw error }
            }
            delete(account: namespace)
            return legacy
        }
        let record = makeRecord(namespace: namespace, key: UUID().uuidString)
        do { try store(record, account: digestAccount); return record.key }
        catch {
            // A simultaneous request may have won the add between our read and add.
            if let winner = try load(account: digestAccount), winner.namespace == namespace { return winner.key }
            throw error
        }
        #else
        UUID().uuidString
        #endif
    }

    public func remove(namespace: String) {
        #if canImport(Security)
        delete(account: account(for: namespace))
        delete(account: namespace) // Legacy account cleanup.
        #endif
    }

    public func pending(origin: String, username: String, role: UserRole) throws -> [PendingOperation] {
        #if canImport(Security)
        let prefix = "\(origin)|\(role.rawValue)|\(username.lowercased())|"
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: Self.service,
            kSecReturnAttributes as String: true,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitAll
        ]
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecItemNotFound { return [] }
        guard status == errSecSuccess, let rows = result as? [[String: Any]] else { throw RentalCoreError.sessionUnavailable }
        let decoder = JSONDecoder()
        return rows.compactMap { row in
            guard let account = row[kSecAttrAccount as String] as? String,
                  let data = row[kSecValueData as String] as? Data else { return nil }
            if let record = try? decoder.decode(StoredOperation.self, from: data),
               record.namespace.hasPrefix(prefix) {
                return PendingOperation(key: record.key, namespace: record.namespace, action: record.action, createdAt: record.createdAt)
            }
            // Include old un-migrated entries in recovery results as well.
            guard account.hasPrefix(prefix), let legacyKey = String(data: data, encoding: .utf8) else { return nil }
            let record = makeRecord(namespace: account, key: legacyKey)
            return PendingOperation(key: record.key, namespace: record.namespace, action: record.action, createdAt: record.createdAt)
        }.sorted { $0.createdAt < $1.createdAt }
        #else
        return []
        #endif
    }

    private struct StoredOperation: Codable {
        let namespace: String
        let key: String
        let action: String
        let createdAt: Int
    }

    private func makeRecord(namespace: String, key: String) -> StoredOperation {
        let bits = namespace.split(separator: "|", omittingEmptySubsequences: false)
        let scope = bits.count >= 6 ? String(bits[5]) : "radnja"
        let action: String
        if scope.hasPrefix("reserve-") { action = "Rezervacija termina" }
        else if scope.hasPrefix("pickup-") { action = "Preuzimanje opreme" }
        else if scope.hasPrefix("return-") { action = "Vraćanje opreme" }
        else if scope.hasPrefix("issue-") { action = "Prijava problema" }
        else if scope == "profile" { action = "Izmena profila" }
        else { action = "Potvrda radnje" }
        return StoredOperation(namespace: namespace, key: key, action: action, createdAt: Int(Date().timeIntervalSince1970))
    }

    private func account(for namespace: String) -> String {
        SHA256.hash(data: Data(namespace.utf8)).map { String(format: "%02x", $0) }.joined()
    }



    #if canImport(Security)
    private func load(account: String) throws -> StoredOperation? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: Self.service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = result as? Data else { throw RentalCoreError.sessionUnavailable }
        return try? JSONDecoder().decode(StoredOperation.self, from: data)
    }

    private func loadLegacy(namespace: String) throws -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: Self.service,
            kSecAttrAccount as String: namespace,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = result as? Data, let value = String(data: data, encoding: .utf8) else { throw RentalCoreError.sessionUnavailable }
        return value
    }

    private func store(_ record: StoredOperation, account: String) throws {
        let data = try JSONEncoder().encode(record)
        let add: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: Self.service,
            kSecAttrAccount as String: account,
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        ]
        let status = SecItemAdd(add as CFDictionary, nil)
        guard status == errSecSuccess || status == errSecDuplicateItem else { throw RentalCoreError.sessionUnavailable }
        if status == errSecDuplicateItem { throw DuplicateAccount() }
    }

    private struct DuplicateAccount: Error {}

    private func delete(account: String) {
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: Self.service, kSecAttrAccount as String: account]
        SecItemDelete(query as CFDictionary)
    }
    #endif
}
