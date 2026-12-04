---
description: Set the Dagu Console theme and language, protect your account with two-factor authentication, and recover access if you lose the device.
---

# Account

Your Dagu Console account opens every workspace you belong to. To manage it, select your email address at the bottom of the sidebar in [Dagu Console](https://console.dagu.sh). This opens **Your account**.

Signing in to Dagu Console is separate from signing in to a Dagu server. A server's own sign-in is configured on the server; see [Authentication](/server-admin/authentication/).

## Appearance

Under **Appearance**, choose the **Theme** (**Same as the system**, **Light**, or **Dark**) and the **Language** of the console. Both apply to the browser you set them in.

## Two-Factor Authentication

Two-factor authentication asks for a code from an authenticator app each time you sign in. Each person turns it on for their own account, whatever their role in a workspace. Workspace owners cannot turn it on for members or require it.

### Turn It On

1. On **Your account**, under **Two-factor authentication**, select **Turn on**.
2. Dagu Console signs you out of every browser, so no session opened with your password alone stays signed in. Sign in again.
3. Scan the QR code with an authenticator app, such as 1Password, Google Authenticator, or Microsoft Authenticator, and enter the six-digit code it shows.
4. Copy the recovery code shown next and keep it somewhere safe, such as a password manager. It is the only way to sign in without the app.

**Two-factor authentication** then shows **On**, and every sign-in asks for a code.

### Remembered Browsers

When you enter a code, you can have the browser remembered. That browser then signs in without a code for 30 days, even after you sign out. A new browser or device always asks for a code.

### Lose Access to the App

1. At the code prompt, choose to use a recovery code instead, and enter the one you saved. You then get a new recovery code; save it, as the old one no longer works.
2. On **Your account**, select **Turn off** under **Two-factor authentication**, then **Turn on** again, and set up the app on your new device at the next sign-in.

If you have neither the app nor the recovery code, [contact the Dagu team](https://dagu.sh/contact) from the account's email address.

### Turn It Off

On **Your account**, select **Turn off** under **Two-factor authentication**. Sign-in stops asking for a code, and your registered authenticator apps are removed, so turning it on again sets up a new one.

## Related Pages

- [Members](/overview/console-members)
- [Dagu Cloud](/overview/dagu-cloud)
- [Plans and Licenses](/overview/self-host-license)
