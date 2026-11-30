# Other devices

FormAT runs on one computer, but you can carry on from your phone or another computer on the same network.

## Pairing

1. On the computer running FormAT, open Settings, Other devices, and choose Open to other devices.
2. Scan the code with your phone's camera, or open the link shown under it on the other device.
3. The other device's browser warns that it does not know the certificate. That is expected: FormAT makes its own certificate for this computer the first time you open it to other devices. Open the certificate details in the warning and check that its SHA-256 fingerprint matches the one Settings shows under the code, then continue. The browser remembers the certificate after that.
4. The other device shows a waiting page with its name (for example "iPhone, Safari"), a six-digit check number and the certificate fingerprint. On the computer, Settings, Other devices shows the same request with the same name, check number and fingerprint. If they match the device in your hand, choose Allow; otherwise choose Turn down.
5. The other device opens FormAT, paired, within a few seconds. It sees the same chats, live, both ways: start a chat on the computer and continue it on the phone.

Nothing is paired until you choose Allow in FormAT's window on the computer. A device that is turned down, or that waits more than five minutes, has to scan a new code.

Each code pairs one device and lasts five minutes; Settings shows a new code when it runs out and once a device has used it, so pair each phone or computer with its own scan. A link that was already used, that ran out, or that names a different certificate, shows a page saying so; scan the code shown now.

Only FormAT's window on the computer shows the pairing code and link, and only it can open FormAT to other devices, allow a device, unpair one or forget them all. A paired phone sees the paired devices and the fingerprint, but not the code, and cannot pair, unpair or forget devices. Agents connected over MCP or the command line cannot either.

A device that is not paired gets a page saying so.

## Paired devices

Settings, Other devices lists every paired device with the browser it paired from, when it paired and when it was last seen. Unpair beside a device stops that device at once, including a page it has open, and leaves the others paired. Forget paired devices unpairs every device at once and changes the code. Close to other devices stops FormAT listening on the network; paired devices stay paired and work again when you open it again.

## How the connection is kept private

FormAT listens on your network (port 8492) only while this is on, and only over https: a plain http request to that port gets no answer. The certificate and its private key stay in FormAT's data folder, readable by your user account only. The certificate lasts about two years; FormAT makes a new one shortly before it expires, and each browser warns once more.

The code is a secret until it is used, and it runs out after five minutes. A device that uses it still needs you to choose Allow on the computer, so check the name and check number before you do: a request you did not expect, or one whose check number differs from your device's page, is not your device. Paired devices use FormAT as you, with your API key; unpair a device you no longer use or have lost.

Devices paired with a version of FormAT before this change have to pair again once.

## Share links

An artifact's Share button makes a read-only link to its latest version. While other devices are open the link uses your network address over https, so anyone on your network with the link can open that one artifact, without being paired; their browser shows the same certificate warning. Stop sharing makes the link answer "no longer shared".

## On a phone

On a narrow screen the sidebar is a drawer: it starts closed, opens with the button at the top left, and closes when you pick a chat.
