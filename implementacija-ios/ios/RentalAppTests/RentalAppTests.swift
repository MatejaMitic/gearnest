import XCTest
import UIKit
import RentalCore
@testable import RentalApp

final class RentalAppTests: XCTestCase {
    func testSharedCorePricingIsAvailableToXCTest() {
        XCTAssertEqual(RentalRules.amount(rateParePerHour: 12_000, seconds: 3_600), 12_000)
    }

    @MainActor
    func testReturnPhotoIsReadableAndFitsTheUploadLimit() throws {
        let format = UIGraphicsImageRendererFormat.default()
        format.scale = 1
        let source = UIGraphicsImageRenderer(size: CGSize(width: 2_400, height: 1_200), format: format)
            .image { context in
                UIColor.systemBlue.setFill()
                context.fill(CGRect(x: 0, y: 0, width: 2_400, height: 1_200))
            }
        let data = try XCTUnwrap(normalizedJPEG(source))
        let image = try XCTUnwrap(UIImage(data: data)?.cgImage)
        XCTAssertEqual(image.width, 1_600)
        XCTAssertEqual(image.height, 800)
        XCTAssertLessThanOrEqual(data.count, 2 * 1_024 * 1_024)
        XCTAssertEqual(Array(data.prefix(2)), [0xFF, 0xD8])
    }

    func testSavedSessionIsScopedToItsAccountAndOrigin() throws {
        let vault = KeychainSessionVault()
        let name = "test-" + UUID().uuidString
        let host = "https://demo.invalid:8766"
        defer { try? vault.remove(host: host, username: name, role: .user) }
        try vault.save(token: "test-session", host: host, username: name, role: .user)
        XCTAssertEqual(try vault.load(host: host, username: name, role: .user), "test-session")
        XCTAssertNil(try vault.load(host: host, username: name, role: .admin))
        XCTAssertNil(try vault.load(host: host, username: name + "2", role: .user))
        XCTAssertNil(try vault.load(host: "https://demo.invalid:8888", username: name, role: .user))
        try vault.remove(host: host, username: name, role: .user)
        XCTAssertNil(try vault.load(host: host, username: name, role: .user))
    }
}
