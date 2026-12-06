// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "RentalCore",
    platforms: [.iOS(.v16), .macOS(.v13)],
    products: [.library(name: "RentalCore", targets: ["RentalCore"])],
    targets: [
        .target(name: "RentalCore"),
        .testTarget(name: "RentalCoreTests", dependencies: ["RentalCore"])
    ]
)
