// swift-tools-version:5.9
import PackageDescription

let package = Package(
	name: "ARRemindersHelper",
	platforms: [
		.macOS(.v13),
	],
	products: [
		.executable(name: "ar-reminders-helper", targets: ["ARRemindersHelper"]),
	],
	targets: [
		.executableTarget(
			name: "ARRemindersHelper",
			dependencies: []
		),
	]
)

