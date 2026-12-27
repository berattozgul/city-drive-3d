import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type AssetProgressCallback = (loaded: number, total: number, url: string) => void;

/**
 * Asynchronous asset loading & caching service with in-flight request deduplication
 * (prevents duplicate network fetches and duplicate GPU uploads) and full resource disposal.
 */
export class AssetManager {
  private readonly loadingManager: THREE.LoadingManager;
  private readonly gltfLoader: GLTFLoader;
  private readonly textureLoader: THREE.TextureLoader;

  private readonly gltfCache = new Map<string, GLTF>();
  private readonly gltfInFlight = new Map<string, Promise<GLTF>>();
  private readonly textureCache = new Map<string, THREE.Texture>();
  private readonly textureInFlight = new Map<string, Promise<THREE.Texture>>();
  private readonly jsonCache = new Map<string, unknown>();

  constructor(onProgress?: AssetProgressCallback) {
    this.loadingManager = new THREE.LoadingManager();
    if (onProgress) {
      this.loadingManager.onProgress = (url, loaded, total) => {
        onProgress(loaded, total, url);
      };
    }

    this.gltfLoader = new GLTFLoader(this.loadingManager);
    this.textureLoader = new THREE.TextureLoader(this.loadingManager);
  }

  public getLoadedCount(): number {
    return this.gltfCache.size + this.textureCache.size + this.jsonCache.size;
  }

  public async loadGltf(url: string): Promise<GLTF> {
    const cached = this.gltfCache.get(url);
    if (cached) {
      return cached;
    }

    const pending = this.gltfInFlight.get(url);
    if (pending) {
      return pending;
    }

    const promise = this.gltfLoader
      .loadAsync(url)
      .then((gltf) => {
        this.gltfCache.set(url, gltf);
        return gltf;
      })
      .finally(() => {
        this.gltfInFlight.delete(url);
      });

    this.gltfInFlight.set(url, promise);
    return promise;
  }

  public async loadTexture(url: string): Promise<THREE.Texture> {
    const cached = this.textureCache.get(url);
    if (cached) {
      return cached;
    }

    const pending = this.textureInFlight.get(url);
    if (pending) {
      return pending;
    }

    const promise = this.textureLoader
      .loadAsync(url)
      .then((texture) => {
        this.textureCache.set(url, texture);
        return texture;
      })
      .finally(() => {
        this.textureInFlight.delete(url);
      });

    this.textureInFlight.set(url, promise);
    return promise;
  }

  public async loadJson<T>(url: string): Promise<T> {
    if (this.jsonCache.has(url)) {
      return this.jsonCache.get(url) as T;
    }

    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) {
      throw new Error(`Failed to load JSON asset "${url}" (${response.status})`);
    }

    const data = (await response.json()) as T;
    this.jsonCache.set(url, data);
    return data;
  }

  public async loadBinary(url: string): Promise<ArrayBuffer> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to load binary asset "${url}" (${response.status})`);
    }
    return response.arrayBuffer();
  }

  public dispose(): void {
    for (const texture of this.textureCache.values()) {
      texture.dispose();
    }
    for (const gltf of this.gltfCache.values()) {
      gltf.scene.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.geometry.dispose();
          if (Array.isArray(node.material)) {
            node.material.forEach((m) => m.dispose());
          } else {
            node.material.dispose();
          }
        }
      });
    }
    this.textureCache.clear();
    this.textureInFlight.clear();
    this.gltfCache.clear();
    this.gltfInFlight.clear();
    this.jsonCache.clear();
  }
}
