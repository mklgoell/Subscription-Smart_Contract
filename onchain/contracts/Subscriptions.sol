// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "./interfaces/IERC20.sol";

/// @title Subscriptions (Test-mode autopay scheduler)
/// @notice Minimal subscription pull contract: schedules charges and validates allowance via transferFrom(payer->payer)
contract Subscriptions {
    // --- ReentrancyGuard (minimal) ---
    uint256 private constant _NOT_ENTERED = 1;
    uint256 private constant _ENTERED = 2;
    uint256 private _status = _NOT_ENTERED;
    modifier nonReentrant() {
        require(_status != _ENTERED, "REENTRANT");
        _status = _ENTERED;
        _;
        _status = _NOT_ENTERED;
    }

    struct Sub {
        address payer;     // 20
        address token;     // 20
        address merchant;  // 20 (unused in test mode but stored)
        uint96 amount;     // fits typical USDT amounts
        uint64 interval;   // seconds
        uint64 nextCharge; // timestamp
        bool active;       // 1 byte
    }

    mapping(address => Sub) public subs;

    event Subscribed(
        address indexed payer,
        address indexed token,
        address indexed merchant,
        uint256 amount,
        uint64 intervalSecs,
        uint64 startAt
    );
    event Charged(
        address indexed payer,
        address indexed token,
        uint256 amount,
        uint64 chargedAt,
        uint64 nextCharge
    );
    event ChargeFailed(
        address indexed payer,
        address indexed token,
        uint256 amount,
        uint64 failedAt
    );
    event Cancelled(address indexed payer);

    function subscribe(
        address token,
        address merchant,
        uint256 amount,
        uint64 intervalSecs,
        uint64 startAt
    ) external nonReentrant {
        require(amount > 0, "amount=0");
        // Allow short intervals for testing (5 minutes minimum)
        require(intervalSecs >= 300, "interval<5m");

        subs[msg.sender] = Sub({
            payer: msg.sender,
            token: token,
            merchant: merchant,
            amount: uint96(amount),
            interval: intervalSecs,
            nextCharge: startAt,
            active: true
        });

        emit Subscribed(msg.sender, token, merchant, amount, intervalSecs, startAt);
    }

    function cancel() external nonReentrant {
        Sub storage s = subs[msg.sender];
        require(s.payer == msg.sender, "not payer");
        require(s.active, "inactive");
        s.active = false;
        emit Cancelled(msg.sender);
    }

    /// @notice Keeper/anyone can call process for a payer when due
    function process(address payer) public nonReentrant {
        Sub storage s = subs[payer];
        require(s.active, "inactive");
        require(block.timestamp >= s.nextCharge, "not due");

        // REAL MODE: pull funds from payer to merchant
        // Use low-level call to support tokens that return no bool
        bytes memory data = abi.encodeWithSelector(IERC20.transferFrom.selector, payer, s.merchant, s.amount);
        (bool ok, bytes memory ret) = s.token.call(data);
        bool success = ok && (ret.length == 0 || abi.decode(ret, (bool)));
        if (!success) {
            emit ChargeFailed(payer, s.token, s.amount, uint64(block.timestamp));
            revert("pull failed");
        }

        // effects after successful interaction (CEI)
        unchecked {
            s.nextCharge = s.nextCharge + s.interval;
        }
        emit Charged(payer, s.token, s.amount, uint64(block.timestamp), s.nextCharge);
    }
}
