import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { canPinConfirm, isDoubtfulDistance, isWeakPin } from "../src/lib/pin-rules";

describe("PIN as confirmation of a doubtful face", () => {
  it("accepts the owner when the face is similar but not certain", () => {
    assert.equal(canPinConfirm({ ownerId: "1", ownerDistance: 0.62, nearestDistance: 0.62, certainEmployeeId: null }), true);
  });

  it("rejects a clearly different face even with the right PIN", () => {
    assert.equal(canPinConfirm({ ownerId: "1", ownerDistance: 0.95, nearestDistance: 0.95, certainEmployeeId: null }), false);
    assert.equal(canPinConfirm({ ownerId: "1", ownerDistance: 0.7, nearestDistance: 0.7, certainEmployeeId: null }), false);
  });

  it("rejects the PIN of somebody else when the face is certainly another employee", () => {
    assert.equal(canPinConfirm({ ownerId: "1", ownerDistance: 0.6, nearestDistance: 0.6, certainEmployeeId: "2" }), false);
    assert.equal(canPinConfirm({ ownerId: "2", ownerDistance: 0.3, nearestDistance: 0.3, certainEmployeeId: "2" }), true);
  });

  it("accepts a twin slightly behind, but not an owner clearly behind somebody else", () => {
    assert.equal(canPinConfirm({ ownerId: "1", ownerDistance: 0.358, nearestDistance: 0.262, certainEmployeeId: null }), true);
    assert.equal(canPinConfirm({ ownerId: "1", ownerDistance: 0.68, nearestDistance: 0.5, certainEmployeeId: null }), false);
  });

  it("rejects an owner without a registered face", () => {
    assert.equal(canPinConfirm({ ownerId: "1", ownerDistance: null, nearestDistance: 0.6, certainEmployeeId: null }), false);
    assert.equal(isDoubtfulDistance(Number.NaN), false);
  });
});

describe("employees allowed to mark with the PIN alone", () => {
  it("accepts the owner even when the camera does not recognize the face", () => {
    assert.equal(canPinConfirm({ ownerId: "1", ownerDistance: 0.95, nearestDistance: 0.9, certainEmployeeId: null, pinOnly: true }), true);
    assert.equal(canPinConfirm({ ownerId: "1", ownerDistance: 0.68, nearestDistance: 0.5, certainEmployeeId: null, pinOnly: true }), true);
  });

  it("still rejects the PIN when the face is certainly another employee", () => {
    assert.equal(canPinConfirm({ ownerId: "1", ownerDistance: 0.9, nearestDistance: 0.3, certainEmployeeId: "2", pinOnly: true }), false);
  });

  it("still requires a registered face for the owner", () => {
    assert.equal(canPinConfirm({ ownerId: "1", ownerDistance: null, nearestDistance: 0.6, certainEmployeeId: null, pinOnly: true }), false);
  });
});

describe("weak PINs", () => {
  it("rejects repeated digits and straight runs only", () => {
    for (const pin of ["0000", "7777", "1234", "0123", "4321", "9876"]) assert.equal(isWeakPin(pin), true, pin);
    for (const pin of ["1235", "8052", "1122", "9012"]) assert.equal(isWeakPin(pin), false, pin);
  });
});
