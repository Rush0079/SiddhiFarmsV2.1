export {
  PassLocation,
  PASS_LOCATION_META,
  StaffGateAccess,
  STAFF_GATE_OPTIONS,
  isWaterParkBooking,
  isWaterParkPassEligible,
  normalizeGateAccess,
  getGateAccessLabel,
  getPermittedLocations,
  canAccessGateLocation,
  createEmptyPassState,
  normalizePassState,
  computeGateCheckInPlan,
  applyGateAdmission,
  extractPassTokenFromScan,
} from './models/waterpark-pass.model'

export { default as WaterParkQrPassCard } from './components/waterpark-qr-pass/waterpark-qr-pass'
export { default as GateScanner } from './components/gate-scanner/gate-scanner'
