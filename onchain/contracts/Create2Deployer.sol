// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Create2Deployer (fallback when EIP-2470 not available)
/// @notice Simple CREATE2 deployer. Note: If deployed via normal CREATE, its
///         address will differ across chains, so children deployed via it will
///         also differ across chains.
contract Create2Deployer {
    event Deployed(address addr, bytes32 salt);

    function deploy(bytes32 salt, bytes memory code) external payable returns (address addr) {
        require(code.length != 0, "code=0");
        // solhint-disable-next-line no-inline-assembly
        assembly {
            addr := create2(callvalue(), add(code, 0x20), mload(code), salt)
        }
        require(addr != address(0), "create2 failed");
        emit Deployed(addr, salt);
    }
}

