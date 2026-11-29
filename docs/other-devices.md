# Other devices

FormAT runs on one computer, but you can carry on from your phone or another computer on the same network.

## Pairing

1. On the computer running FormAT, open Settings, Other devices, and choose Open to other devices.
2. Scan the code with your phone's camera, or open the link shown under it on the other device.
3. The other device's browser warns that it does not know the certificate. That is expected: FormAT makes its own certificate for this computer the first time you open it to other devices. Open the certificate details in the warning and check that its SHA-256 fingerprint matches the one Settings shows under the code, then continue. The browser remembers the certificate after that.
4. The other device opens FormAT, paired. It sees the same chats, live, both ways: start a chat on the computer and continue it on the phone.

Each code pairs one device. Once a device has used it, Settings shows a new code, so pair each phone or computer with its own scan. A link that was already used, or that names a different certificate, shows a page saying so; scan the code shown now.

A device that is not paired gets a page saying so.

## Paired devices

Settings, Other devices lists every paired device with the browser it paired from, when it paired and when it was last seen. Unpair beside a device stops that device at once, including a page it has open, and leaves the others paired. Forget paired devices unpairs every device at once and changes the code. Close to other devices stops FormAT listening on the network; paired devices stay paired and work again when you open it again.

## How the connection is kept private

FormAT listens on your network (port 8492) only while this is on, and only over https: a plain http request to that port gets no answer. The certificate and its private key stay in FormAT's data folder, readable by your user account only. The certificate lasts about two years; FormAT makes a new one shortly before it expires, and each browser warns once more.

The code is a secret until it is used: anyone on your network who has an unused code can pair a device and use FormAT as you, with your API key. Share it only with your own devices, and unpair a device you no longer use or have lost.

Devices paired with a version of FormAT before this change have to pair again once.

## Share links

An artifact's Share button makes a read-only link to its latest version. While other devices are open the link uses your network address over https, so anyone on your network with the link can open that one artifact, without being paired; their browser shows the same certificate warning. Stop sharing makes the link answer "no longer shared".

## On a phone

On a narrow screen the sidebar is a drawer: it starts closed, opens with the button at the top left, and closes when you pick a chat.
