import Foundation
#if canImport(Security)
import Security
#endif

/// The credential namespace deliberately includes normalized API host and identity.
public protocol SessionVault: Sendable {
    func load(host: String, username: String, role: UserRole) throws -> String?
    func save(token: String, host: String, username: String, role: UserRole) throws
    func remove(host: String, username: String, role: UserRole) throws
}

public struct KeychainSessionVault: SessionVault {
    public init() {}
    private func key(host: String, username: String, role: UserRole) -> String {
        let url = URL(string: host)
        let scheme = url?.scheme?.lowercased() ?? "http"
        let hostname = url?.host?.lowercased() ?? host.lowercased()
        let port = url?.port ?? (scheme == "https" ? 443 : 80)
        return "\(scheme)|\(hostname)|\(port)|\(role.rawValue)|\(username.lowercased())"
    }
    public func load(host: String, username: String, role: UserRole) throws -> String? {
        #if canImport(Security)
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "edu.etf.pki.rental.session", kSecAttrAccount as String: key(host: host, username: username, role: role), kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = result as? Data, let token = String(data: data, encoding: .utf8) else { throw RentalCoreError.sessionUnavailable }
        return token
        #else
        return nil
        #endif
    }
    public func save(token: String, host: String, username: String, role: UserRole) throws {
        #if canImport(Security)
        let account = key(host: host, username: username, role: role)
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "edu.etf.pki.rental.session", kSecAttrAccount as String: account]
        let data = Data(token.utf8)
        let update = SecItemUpdate(query as CFDictionary, [kSecValueData as String: data, kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly] as CFDictionary)
        if update == errSecItemNotFound {
            var insert = query
            insert[kSecValueData as String] = data
            insert[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            let status = SecItemAdd(insert as CFDictionary, nil)
            guard status == errSecSuccess else { throw RentalCoreError.sessionUnavailable }
        } else if update != errSecSuccess { throw RentalCoreError.sessionUnavailable }
        #endif
    }
    public func remove(host: String, username: String, role: UserRole) throws {
        #if canImport(Security)
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "edu.etf.pki.rental.session", kSecAttrAccount as String: key(host: host, username: username, role: role)]
        let status = SecItemDelete(query as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw RentalCoreError.sessionUnavailable }
        #endif
    }
}
