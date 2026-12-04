// AppDelegate.swift — Rift Ascent iOS wrapper
//
// No app-level work happens here beyond creating the window. The game, the
// store, and Restore Purchases all live in ViewController + StoreManager.
// Kept as the classic UIApplicationDelegate (no SceneDelegate): a game is
// single-window, and the classic delegate is the smallest correct shape.

import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = ViewController()
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
}
