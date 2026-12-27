import { Cartesian3, Cartographic, Math as CesiumMath, Matrix4, Transforms } from 'cesium';
import * as THREE from 'three';
import type { Wgs84Coordinate } from '../../types/geo';

/**
 * Pure right-handed rotation mapping Three.js Y-up local space (+X East, +Y Up, +Z South / -Z North)
 * into Cesium's Z-up ENU space (+X East, +Y North, +Z Up).
 * Determinant is strictly +1 (no mirroring).
 */
const THREE_LOCAL_TO_CESIUM_ENU = new Matrix4(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);

/**
 * Double-precision WGS84 <-> ECEF <-> Local Kielce ENU (Three.js Y-up) coordinate transformer.
 *
 * Independent from gameplay and rendering logic. All large Earth-scale (~6.37M m) translations
 * are cancelled in IEEE 754 Float64 before coordinates enter Three.js / WebGL Float32 shaders.
 */
export class GeoTransform {
  private readonly origin: Wgs84Coordinate;
  private readonly originEcef: Cartesian3;
  private readonly threeToEcef: Matrix4;
  private readonly ecefToThree: Matrix4;

  // Scratch matrices for zero-allocation per-frame camera sync
  private readonly scratchViewMatrix = new Matrix4();
  private readonly scratchCamWorldMatrix = new Matrix4();
  private readonly scratchThreeMatrix = new THREE.Matrix4();

  constructor(origin: Wgs84Coordinate) {
    this.origin = origin;
    this.originEcef = Cartesian3.fromDegrees(
      origin.longitude,
      origin.latitude,
      origin.elevationMeters,
    );

    const enuToEcef = Transforms.eastNorthUpToFixedFrame(this.originEcef);
    this.threeToEcef = Matrix4.multiply(enuToEcef, THREE_LOCAL_TO_CESIUM_ENU, new Matrix4());
    this.ecefToThree = Matrix4.inverseTransformation(this.threeToEcef, new Matrix4());
  }

  public getOrigin(): Wgs84Coordinate {
    return this.origin;
  }

  public getThreeToEcefMatrix(): Matrix4 {
    return Matrix4.clone(this.threeToEcef, new Matrix4());
  }

  /**
   * Converts a WGS84 geographical coordinate to Three.js local Y-up ENU meters.
   */
  public wgs84ToThreeLocal(coord: Wgs84Coordinate, target = new THREE.Vector3()): THREE.Vector3 {
    const ecef = Cartesian3.fromDegrees(coord.longitude, coord.latitude, coord.elevationMeters);
    const local = Matrix4.multiplyByPoint(this.ecefToThree, ecef, new Cartesian3());
    return target.set(local.x, local.y, local.z);
  }

  /**
   * Converts a Three.js local Y-up ENU position (meters) to Cesium ECEF Cartesian3 (Float64).
   */
  public threeLocalToEcef(local: THREE.Vector3, result = new Cartesian3()): Cartesian3 {
    return Matrix4.multiplyByPoint(
      this.threeToEcef,
      new Cartesian3(local.x, local.y, local.z),
      result,
    );
  }

  /**
   * Returns the normalized local Up (+Y) unit vector in Cesium ECEF space.
   */
  public getLocalUpEcef(result = new Cartesian3()): Cartesian3 {
    Matrix4.multiplyByPointAsVector(this.threeToEcef, new Cartesian3(0, 1, 0), result);
    return Cartesian3.normalize(result, result);
  }

  /**
   * Converts a Three.js local Y-up ENU position (meters) back to WGS84 geographical coordinates.
   */
  public threeLocalToWgs84(local: THREE.Vector3): Wgs84Coordinate {
    const ecef = this.threeLocalToEcef(local);
    const carto = Cartographic.fromCartesian(ecef);
    return {
      latitude: CesiumMath.toDegrees(carto.latitude),
      longitude: CesiumMath.toDegrees(carto.longitude),
      elevationMeters: carto.height,
    };
  }

  /**
   * Converts a compass heading in degrees (0° = North/-Z, 90° = East/+X, 180° = South/+Z)
   * into a Three.js Y-axis rotation in radians for models whose forward axis is -Z.
   */
  public headingDegreesToYawRadians(headingDegrees: number): number {
    return -CesiumMath.toRadians(headingDegrees);
  }

  /**
   * Computes a Three.js camera world matrix from Cesium's Float64 ECEF viewMatrix.
   * Performs the ~6.37M m ECEF translation cancellation in Float64 on the CPU to prevent WebGL jitter.
   */
  public syncThreeCameraFromCesiumView(
    cesiumViewMatrix: Matrix4,
    threeCamera: THREE.PerspectiveCamera,
  ): void {
    // M_view_three = M_view_cesium * M_threeToEcef  (Float64)
    Matrix4.multiply(cesiumViewMatrix, this.threeToEcef, this.scratchViewMatrix);
    // M_world_threeCam = inv(M_view_three)          (Float64)
    Matrix4.inverseTransformation(this.scratchViewMatrix, this.scratchCamWorldMatrix);

    // Cesium Matrix4 stores 16 elements in column-major order, matching THREE.Matrix4.elements
    this.scratchThreeMatrix.fromArray(this.scratchCamWorldMatrix as unknown as readonly number[]);
    this.scratchThreeMatrix.decompose(
      threeCamera.position,
      threeCamera.quaternion,
      threeCamera.scale,
    );
    threeCamera.updateMatrixWorld(true);
  }
}
