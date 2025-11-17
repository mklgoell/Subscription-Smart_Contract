Create2 Deployment (Deterministic Address)

Overview
- Deploy `Subscriptions.sol` deterministically via CREATE2 so it can live at the same address across EVM chains.
- Uses EIP-2470 Singleton Factory (0xce0042B868300000d44A59004Da54A005ffdcf9f) when available; otherwise falls back to a local `Create2Deployer`.

Commands
- Predict address (uses EIP-2470 as factory for prediction):
  - `pnpm --filter onchain predict`
- Deploy via CREATE2 (prefers EIP-2470, falls back if absent):
  - `pnpm --filter onchain deploy:create2 --network bsctest`

Config
- Salt is read from repo `config/networks.json` at `create2.saltHex` (must be 32-byte hex).
- The final address is deterministic if and only if:
  - Init code is identical (same compiler/settings/constructor args), and
  - Salt is the same, and
  - The CREATE2 deployer address is the same across chains (EIP-2470 is ideal).

FAQ
- Q: Can we add more EVM chains and deploy to one single address?
  - A: Yes, if you deploy via the same CREATE2 deployer address (e.g., EIP-2470 singleton factory) with the same salt and identical init code. If the deployer differs (e.g., a fallback factory deployed via normal CREATE at different addresses per chain), the resulting address will not be identical. The scripts print whether EIP-2470 is present before deploying.

