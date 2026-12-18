import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { canPinConfirm, isDoubtfulDistance, isWeakPin } from "../src/lib/pin-rules";

describe("PIN as confirmation of a doubtful face", () => {
  it("accepts the owner when the face is similar but not certain", () => {
    assert.equal(canPinConfirm({ ownerId: "1", ownerDistance: 0.62, certainEmployeeId: null }), true);
  });

  it("rejects a clearly different face even with the right PIN", () => {
    assert.equal(canPinConfirm({ ownerId: "1", ownerDistance: 0.95, certainEmployeeId: null }), false);
    assert.equal(canPinConfirm({ ownerId: "1", ownerDistance: 0.7, certainEmployeeId: null }), false);
  });

  it("rejects the PIN of somebody else when the face is certainly another employee", () => {
    assert.equal(canPinConfirm({ ownerId: "1", ownerDistance: 0.6, certainEmployeeId: "2" }), false);
    assert.equal(canPinConfirm({ ownerId: "2", ownerDistance: 0.3, certainEmployeeId: "2" }), true);
  });

  it("rejects an owner without a registered face", () => {
    assert.equal(canPinConfirm({ ownerId: "1", ownerDistance: null, certainEmployeeId: null }), false);
    assert.equal(isDoubtfulDistance(Number.NaN), false);
  });
});

describe("weak PINs", () => {
  it("rejects repeated digits and straight runs only", () => {
    for (const pin of ["0000", "7777", "1234", "0123", "4321", "9876"]) assert.equal(isWeakPin(pin), true, pin);
    for (const pin of ["1235", "8052", "1122", "9012"]) assert.equal(isWeakPin(pin), false, pin);
  });
});
