export type PulleyShape = 'disk' | 'hoop';

export type MotionStatus =
  | 'static_equilibrium'
  | 'moving_up'
  | 'moving_down'
  | 'at_bottom'
  | 'at_top';

export interface SimulationParams {
  /** Ramp angle in degrees [0, 85] */
  angleDeg: number;
  /** Usable ramp length in meters [2, 25] */
  rampLength: number;
  /** Block 1 mass on the inclined plane in kg [0.1, 100] */
  mass1: number;
  /** Initial position along ramp from bottom in meters [0, rampLength] */
  initialPosition: number;
  /** Initial velocity along ramp in m/s (positive = up the ramp) */
  initialVelocity: number;
  /** Static friction coefficient [0, 1.5] */
  muStatic: number;
  /** Kinetic friction coefficient [0, muStatic] */
  muKinetic: number;
  /** Gravitational acceleration in m/s² [0.1, 30] */
  gravity: number;
  /** Optional external applied force parallel to ramp in N (+ = up ramp) */
  externalForce: number;
  /** Enable pulley + hanging counterweight mass 2 */
  pulleyEnabled: boolean;
  /** Counterweight mass 2 in kg [0.1, 100] */
  mass2: number;
  /** Enable real pulley moment of inertia & optional bearing friction */
  realPulley: boolean;
  /** Pulley mass in kg (used when realPulley = true) */
  pulleyMass: number;
  /** Pulley radius in meters */
  pulleyRadius: number;
  /** Pulley mass distribution: solid disk (k=0.5) or thin hoop (k=1.0) */
  pulleyShape: PulleyShape;
  /** Equivalent tangential bearing friction force on pulley rim in N */
  pulleyBearingFriction: number;
}

export interface SimulationState {
  /** Elapsed simulation time in seconds */
  time: number;
  /** Position of block 1 along ramp [0, rampLength] in meters */
  position: number;
  /** Velocity of block 1 along ramp in m/s (+ = up ramp) */
  velocity: number;
  /** Cumulative pulley angular rotation in radians (+ = clockwise) */
  pulleyAngle: number;
  /** Cumulative thermal energy dissipated by surface + bearing friction in Joules */
  frictionEnergyLoss: number;
  /** Cumulative energy absorbed by inelastic end-stop bumpers in Joules */
  impactEnergyLoss: number;
  /** Cumulative work performed by external applied force in Joules */
  externalWork: number;
  /** Initial total mechanical energy at t=0 for conservation reference */
  initialMechanicalEnergy: number;
  /** Recent positions for subtle motion trail rendering */
  trail: number[];
}

export interface ForceBreakdown {
  angleRad: number;
  /** Weight of block 1 (m1 * g) in N */
  weight1: number;
  /** Component of P1 parallel to ramp downhill (m1 * g * sin(theta)) in N */
  weight1Parallel: number;
  /** Component of P1 perpendicular into ramp (m1 * g * cos(theta)) in N */
  weight1Perp: number;
  /** Normal force on block 1 in N */
  normal: number;
  /** Weight of hanging mass 2 (m2 * g) in N (0 if pulley disabled) */
  weight2: number;
  /** Maximum static friction force on ramp (mu_s * N) in N */
  maxStaticFriction: number;
  /** Kinetic friction magnitude (mu_k * N) in N */
  kineticFrictionMag: number;
  /** Signed friction force acting on block 1 along +s in N */
  frictionForce: number;
  /** Signed tangential bearing friction force on pulley along +s in N */
  pulleyFrictionForce: number;
  /** Driving force along +s before friction: F_ext + (m2*g if pulley) - m1*g*sin(theta) */
  drivingForce: number;
  /** Net force accelerating block 1 along +s (m1 * a) in N */
  netForce1: number;
  /** Net force accelerating the coupled system (M_eff * a) in N */
  systemNetForce: number;
  /** Rope tension on block 1 side in N (0 if pulley disabled) */
  tension1: number;
  /** Rope tension on block 2 side in N (0 if pulley disabled; equals tension1 for ideal pulley) */
  tension2: number;
  /** Pulley moment of inertia I = k * m_p * R² in kg·m² */
  pulleyInertia: number;
  /** Equivalent rotational inertial mass I / R² in kg */
  pulleyEffectiveMass: number;
  /** Total effective inertial mass of the system in kg */
  effectiveMass: number;
  /** Linear acceleration along +s in m/s² */
  acceleration: number;
  /** Pulley angular velocity omega = v / R in rad/s */
  angularVelocity: number;
  /** Pulley angular acceleration alpha = a / R in rad/s² */
  angularAcceleration: number;
  /** Current physical motion regime */
  status: MotionStatus;
  /** Whether static friction is currently active */
  isStaticFriction: boolean;
  /** Energies (Joules) */
  kinetic1: number;
  kinetic2: number;
  kineticPulley: number;
  kineticTotal: number;
  potential1: number;
  potential2: number;
  potentialTotal: number;
  mechanicalTotal: number;
  /** Energy conservation residual: (E_mec - E_mec0) + E_fric + E_impact - W_ext */
  conservationError: number;
}

export interface TelemetrySample {
  t: number;
  s: number;
  v: number;
  a: number;
  kinetic: number;
  potential: number;
  dissipated: number;
  mechanical: number;
  friction: number;
  tension1: number;
  tension2: number;
  netForce: number;
}

export interface VectorVisibility {
  showVectors: boolean;
  showComponents: boolean;
  showResultant: boolean;
  showGrid: boolean;
  showTrail: boolean;
}

export interface ScenarioPreset {
  id: string;
  name: string;
  subtitle: string;
  tag: string;
  params: Partial<SimulationParams>;
}

export interface SurfacePreset {
  id: string;
  name: string;
  muStatic: number;
  muKinetic: number;
}

export interface GravityPreset {
  id: string;
  name: string;
  gravity: number;
}
