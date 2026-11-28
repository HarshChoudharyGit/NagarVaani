import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Box, Layers, RotateCcw, Maximize2, MapPin, AlertTriangle,
  Route as RouteIcon, Users, Shield, Search, Eye
} from 'lucide-react';
import { api } from '../services/api';

const ORIGIN_LAT = 25.4484;
const ORIGIN_LNG = 81.8340;
const SCALE = 11100; // degrees -> scene units (~10m per unit)

function latLngToXZ(lat: number, lng: number): [number, number] {
  const x = (lng - ORIGIN_LNG) * SCALE * Math.cos((ORIGIN_LAT * Math.PI) / 180);
  const z = -(lat - ORIGIN_LAT) * SCALE;
  return [x, z];
}

const PRIORITY_COLORS: Record<string, number> = {
  urgent: 0xdc2626,
  high: 0xd18a48,
  medium: 0x183a35,
  low: 0x059669,
};

const BUILDING_COLORS: Record<string, number> = {
  landmark: 0xd18a48,
  municipal: 0x183a35,
  commercial: 0xd6d3c9,
  residential: 0xe6e4dc,
  public_facility: 0x9bb8ab,
  school: 0xc2d8cc,
};

export const DigitalTwinPage: React.FC = () => {
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [overview, setOverview] = useState<any>(null);
  const [buildingsData, setBuildingsData] = useState<any>(null);
  const [complaintsData, setComplaintsData] = useState<any>(null);
  const [clustersData, setClustersData] = useState<any>(null);
  const [routesData, setRoutesData] = useState<any>(null);
  const [workersData, setWorkersData] = useState<any>(null);

  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  const [layers, setLayers] = useState({
    buildings: true,
    roads: true,
    complaints: true,
    priority: true,
    clusters: true,
    routes: true,
    workOrders: true,
  });

  const mountRef = useRef<HTMLDivElement | null>(null);
  const containerWrapRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const leafletRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);

  const loadAll = async () => {
    try {
      const [ov, bld, cmp, cls, rt, wk] = await Promise.all([
        api.getDigitalTwinOverview(),
        api.getDigitalTwinBuildings(),
        api.getDigitalTwinComplaints({ category: categoryFilter, priority: priorityFilter }),
        api.getDigitalTwinClusters(),
        api.getDigitalTwinRoute('latest'),
        api.getDigitalTwinWorkers(),
      ]);
      setOverview(ov);
      setBuildingsData(bld);
      setComplaintsData(cmp);
      setClustersData(cls);
      setRoutesData(rt);
      setWorkersData(wk);
    } catch (e) {
      console.error('Digital Twin load failed', e);
    }
  };

  useEffect(() => {
    loadAll();
  }, [categoryFilter, priorityFilter]);

  const filteredFeatures = (complaintsData?.features || []).filter((f: any) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    const p = f.properties;
    return (
      p.reference_id?.toLowerCase().includes(q) ||
      p.landmark?.toLowerCase().includes(q) ||
      p.area?.toLowerCase().includes(q) ||
      p.category?.toLowerCase().includes(q)
    );
  });

  // 3D Three.js Scene
  useEffect(() => {
    if (viewMode !== '3d' || !mountRef.current || !buildingsData) return;
    const el = mountRef.current;
    const width = el.clientWidth || 800;
    const height = el.clientHeight || 540;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf6f5f0);
    scene.fog = new THREE.FogExp2(0xf6f5f0, 0.0014);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.5, 2000);
    camera.position.set(110, 125, 165);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2.15;
    controlsRef.current = controls;

    // Lights
    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const dirLight = new THREE.DirectionalLight(0xfff8e7, 0.9);
    dirLight.position.set(120, 200, 100);
    dirLight.castShadow = true;
    scene.add(dirLight);

    // Ground & Subtle Civic Grid
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(800, 800),
      new THREE.MeshStandardMaterial({ color: 0xeceae2, roughness: 0.95 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    const grid = new THREE.GridHelper(600, 40, 0xc7c3b7, 0xdedbd2);
    grid.position.y = 0.05;
    scene.add(grid);

    const clickableMeshes: THREE.Object3D[] = [];

    // Layer 1: Extruded 3D Buildings
    if (layers.buildings && buildingsData?.features) {
      buildingsData.features.forEach((feat: any) => {
        const ring = feat.geometry.coordinates[0];
        const shape = new THREE.Shape();
        ring.forEach(([lng, lat]: [number, number], idx: number) => {
          const [x, z] = latLngToXZ(lat, lng);
          if (idx === 0) shape.moveTo(x, -z);
          else shape.lineTo(x, -z);
        });
        const h = (feat.properties.height_m || 12) * 0.8;
        const geom = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
        geom.rotateX(-Math.PI / 2);
        const col = BUILDING_COLORS[feat.properties.category] || 0xe0ddd3;
        const mesh = new THREE.Mesh(
          geom,
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.75, metalness: 0.05 })
        );
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = { type: 'building', data: feat.properties };
        scene.add(mesh);
        clickableMeshes.push(mesh);
      });
    }

    // Layer 2: Roads
    if (layers.roads && buildingsData?.roads?.features) {
      buildingsData.roads.features.forEach((road: any) => {
        const pts = road.geometry.coordinates.map(([lng, lat]: [number, number]) => {
          const [x, z] = latLngToXZ(lat, lng);
          return new THREE.Vector3(x, 0.25, z);
        });
        const curve = new THREE.CatmullRomCurve3(pts);
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 32, 1.3, 6, false),
          new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.9 })
        );
        scene.add(tube);
      });
    }

    // Layer 3 & 4: Civic Complaints + Priority Halos
    if (layers.complaints) {
      filteredFeatures.forEach((feat: any) => {
        const [lng, lat] = feat.geometry.coordinates;
        const [x, z] = latLngToXZ(lat, lng);
        const p = feat.properties;
        const color = PRIORITY_COLORS[(p.priority || 'medium').toLowerCase()] || 0x183a35;
        const pinHeight = p.priority === 'urgent' ? 16 : p.priority === 'high' ? 12 : 9;

        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.45, pinHeight, 8),
          new THREE.MeshStandardMaterial({ color })
        );
        pole.position.set(x, pinHeight / 2, z);
        pole.userData = { type: 'complaint', data: p };
        scene.add(pole);
        clickableMeshes.push(pole);

        const head = new THREE.Mesh(
          new THREE.SphereGeometry(1.7, 16, 16),
          new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25 })
        );
        head.position.set(x, pinHeight + 1.4, z);
        head.userData = { type: 'complaint', data: p };
        scene.add(head);
        clickableMeshes.push(head);

        if (layers.priority && (p.priority === 'urgent' || p.priority === 'high')) {
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(2.5, 4.0, 24),
            new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(x, 0.35, z);
          scene.add(ring);
        }
      });
    }

    // Layer 5: Community Pulse Clusters
    if (layers.clusters && clustersData?.clusters) {
      clustersData.clusters.forEach((cl: any) => {
        if (cl.latitude == null || cl.longitude == null) return;
        const [x, z] = latLngToXZ(cl.latitude, cl.longitude);
        const radius = 5 + cl.citizen_reports_count * 2.5;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(radius - 1.2, radius, 32),
          new THREE.MeshBasicMaterial({ color: 0xd18a48, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(x, 0.45, z);
        ring.userData = { type: 'cluster', data: cl };
        scene.add(ring);
        clickableMeshes.push(ring);
      });
    }

    // Layer 6: Field-Worker Routes
    if (layers.routes && routesData?.routes) {
      const colors = [0x183a35, 0xd18a48, 0x2563eb, 0x9333ea];
      routesData.routes.forEach((rt: any, idx: number) => {
        const coords = rt.geometry?.coordinates || [];
        if (coords.length < 2) return;
        const pts = coords.map(([lng, lat]: [number, number]) => {
          const [x, z] = latLngToXZ(lat, lng);
          return new THREE.Vector3(x, 1.2, z);
        });
        const curve = new THREE.CatmullRomCurve3(pts);
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 48, 0.75, 8, false),
          new THREE.MeshStandardMaterial({ color: colors[idx % colors.length], emissive: colors[idx % colors.length], emissiveIntensity: 0.15 })
        );
        scene.add(tube);
      });
    }

    // Layer 7: Simulated Workers
    if (layers.workOrders && workersData?.workers) {
      workersData.workers.forEach((w: any) => {
        const [x, z] = latLngToXZ(w.latitude, w.longitude);
        const beacon = new THREE.Mesh(
          new THREE.ConeGeometry(2.0, 5.0, 4),
          new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.3 })
        );
        beacon.position.set(x, 3.0, z);
        beacon.userData = { type: 'worker', data: w };
        scene.add(beacon);
        clickableMeshes.push(beacon);
      });
    }

    // Click Raycaster
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    const onClick = (ev: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        setSelectedItem(hits[0].object.userData);
      }
    };
    renderer.domElement.addEventListener('click', onClick);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!el) return;
      const nw = el.clientWidth || 800;
      const nh = el.clientHeight || 540;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('click', onClick);
      controls.dispose();
      renderer.dispose();
    };
  }, [viewMode, buildingsData, complaintsData, clustersData, routesData, workersData, layers, categoryFilter, priorityFilter, searchTerm]);

  // 2D Leaflet Fallback Mode
  useEffect(() => {
    if (viewMode !== '2d' || !leafletRef.current) return;
    const map = L.map(leafletRef.current).setView([ORIGIN_LAT, ORIGIN_LNG], 14);
    leafletMapRef.current = map;
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    if (layers.complaints) {
      filteredFeatures.forEach((f: any) => {
        const [lng, lat] = f.geometry.coordinates;
        const p = f.properties;
        L.circleMarker([lat, lng], {
          radius: 7,
          color: '#183A35',
          fillColor: '#D18A48',
          fillOpacity: 0.9,
        })
          .on('click', () => setSelectedItem({ type: 'complaint', data: p }))
          .addTo(map);
      });
    }

    if (layers.routes && routesData?.routes) {
      routesData.routes.forEach((rt: any) => {
        const latlngs = (rt.geometry?.coordinates || []).map(([lng, lat]: [number, number]) => [lat, lng]);
        if (latlngs.length > 1) L.polyline(latlngs, { color: '#183A35', weight: 4 }).addTo(map);
      });
    }

    return () => {
      map.remove();
      leafletMapRef.current = null;
    };
  }, [viewMode, filteredFeatures, routesData, layers]);

  const handleResetCamera = () => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(110, 125, 165);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  };

  const handleFullscreen = () => {
    if (!containerWrapRef.current) return;
    if (!document.fullscreenElement) {
      containerWrapRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  return (
    <div ref={containerWrapRef} className="max-w-[1440px] mx-auto px-4 py-6 space-y-4 bg-background">
      {/* Top Controls Bar */}
      <div className="bg-white border border-border rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <Box className="w-5 h-5 text-accent" />
            <h1 className="text-xl font-extrabold text-primary font-['Manrope']">
              Civic Digital Twin — {overview?.neighbourhood || 'Civil Lines, Prayagraj'}
            </h1>
            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-secondary text-primary">
              OSM + Estimated 3D + Simulated Workers
            </span>
          </div>
          <p className="text-[11px] text-muted mt-0.5">
            {overview?.attribution || 'OpenStreetMap reference with live SQLite civic records.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search ref ID or landmark..."
              className="pl-8 pr-3 py-1.5 text-xs border border-border rounded-lg bg-background/60 w-48"
            />
          </div>

          <div className="flex bg-background border border-border rounded-lg p-0.5 text-xs">
            <button
              onClick={() => setViewMode('3d')}
              className={`px-2.5 py-1 rounded font-semibold ${viewMode === '3d' ? 'bg-primary text-white' : 'text-charcoal'}`}
            >
              3D View
            </button>
            <button
              onClick={() => setViewMode('2d')}
              className={`px-2.5 py-1 rounded font-semibold ${viewMode === '2d' ? 'bg-primary text-white' : 'text-charcoal'}`}
            >
              2D Map
            </button>
          </div>

          <button
            onClick={handleResetCamera}
            className="px-2.5 py-1.5 rounded-lg border border-border text-xs font-semibold text-charcoal hover:bg-secondary/40 inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5 text-accent" />
            <span>Reset</span>
          </button>

          <button
            onClick={handleFullscreen}
            className="px-2.5 py-1.5 rounded-lg border border-border text-xs font-semibold text-charcoal hover:bg-secondary/40 inline-flex items-center gap-1"
          >
            <Maximize2 className="w-3.5 h-3.5 text-accent" />
            <span>Fullscreen</span>
          </button>
        </div>
      </div>

      {/* Main 3-Column Digital Twin Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Sidebar: Layers & Filters */}
        <div className="lg:col-span-3 bg-white border border-border rounded-2xl p-4 space-y-5 shadow-xs">
          <div className="space-y-2.5">
            <h2 className="text-xs font-bold text-primary uppercase tracking-wider flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-accent" />
              <span>Visual Layers</span>
            </h2>
            {[
              { key: 'buildings', label: 'Buildings (Estimated 3D)' },
              { key: 'roads', label: 'Roads & Corridors' },
              { key: 'complaints', label: 'Civic Complaints' },
              { key: 'priority', label: 'Priority Halos' },
              { key: 'clusters', label: 'Community Pulse Clusters' },
              { key: 'routes', label: 'Field-Worker Routes' },
              { key: 'workOrders', label: 'Simulated Workers' },
            ].map((item) => (
              <label key={item.key} className="flex items-center justify-between text-xs p-2 rounded-lg bg-background/60 border border-border cursor-pointer">
                <span className="text-charcoal font-medium">{item.label}</span>
                <input
                  type="checkbox"
                  checked={(layers as any)[item.key]}
                  onChange={(e) => setLayers((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                />
              </label>
            ))}
          </div>

          <div className="space-y-3 pt-3 border-t border-border">
            <div>
              <label className="block text-[11px] font-bold text-muted uppercase mb-1">Category Filter</label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 border border-border rounded-lg bg-background/50"
              >
                <option value="all">All Categories</option>
                <option value="Streetlight">Streetlight</option>
                <option value="Garbage Collection">Garbage Collection</option>
                <option value="Road Damage & Potholes">Road Damage & Potholes</option>
                <option value="Water Leakage & Supply">Water Leakage & Supply</option>
                <option value="Drainage & Sewerage">Drainage & Sewerage</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-muted uppercase mb-1">Priority Filter</label>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 border border-border rounded-lg bg-background/50"
              >
                <option value="all">All Priorities</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-secondary/40 border border-secondary text-[11px] text-primary space-y-1">
            <div className="font-bold">3D Legend</div>
            <div>• Red/Amber Pins: Urgent / High Complaints</div>
            <div>• Amber Rings: Community Pulse Clusters</div>
            <div>• Colored Tubes: Optimized Worker Routes</div>
            <div>• Green Cones: Simulated Field Workers</div>
          </div>
        </div>

        {/* Center Main 3D/2D Viewport */}
        <div className="lg:col-span-6 bg-white border border-border rounded-2xl p-2 shadow-xs relative">
          {viewMode === '3d' ? (
            <div ref={mountRef} className="w-full h-[560px] rounded-xl overflow-hidden cursor-grab active:cursor-grabbing" />
          ) : (
            <div ref={leafletRef} className="w-full h-[560px] rounded-xl overflow-hidden z-0" />
          )}
          <div className="absolute bottom-4 left-4 bg-white/90 backdrop-blur-xs border border-border px-3 py-1.5 rounded-lg text-[11px] text-primary font-semibold">
            {filteredFeatures.length} live complaints • Drag to orbit, scroll to zoom, click any pin/building
          </div>
        </div>

        {/* Right Details Panel */}
        <div className="lg:col-span-3 bg-white border border-border rounded-2xl p-4 space-y-4 shadow-xs">
          <h2 className="text-xs font-bold text-primary uppercase tracking-wider flex items-center gap-1.5 border-b border-border pb-2">
            <Eye className="w-4 h-4 text-accent" />
            <span>Inspector Panel</span>
          </h2>

          {!selectedItem ? (
            <div className="py-12 text-center text-xs text-muted space-y-2">
              <MapPin className="w-8 h-8 text-muted/40 mx-auto" />
              <p>Click any 3D complaint pin, cluster ring, building, or worker beacon to inspect live records.</p>
            </div>
          ) : selectedItem.type === 'complaint' ? (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-accent text-sm">{selectedItem.data.reference_id}</span>
                <span className="px-2 py-0.5 rounded bg-secondary text-primary font-bold uppercase text-[10px]">
                  {selectedItem.data.status}
                </span>
              </div>
              <div className="font-bold text-primary text-sm">{selectedItem.data.category}</div>
              <p className="text-charcoal leading-relaxed">{selectedItem.data.description}</p>
              {selectedItem.data.original_transcript && (
                <div className="p-2.5 rounded-lg bg-background border border-border italic text-[11px] text-muted">
                  "{selectedItem.data.original_transcript}"
                </div>
              )}
              <div className="space-y-1 text-[11px] text-muted">
                <div><strong>Location:</strong> {selectedItem.data.landmark || selectedItem.data.area || 'Prayagraj'} ({selectedItem.data.location_source})</div>
                <div><strong>Department:</strong> {selectedItem.data.department}</div>
                <div><strong>Priority:</strong> {selectedItem.data.priority?.toUpperCase()} ({selectedItem.data.priority_score || 40}/100)</div>
              </div>
              {selectedItem.data.photo_url && (
                <img src={api.getMediaUrl(selectedItem.data.photo_url)} alt="Evidence" className="w-full h-32 object-cover rounded-lg border border-border" />
              )}
              {selectedItem.data.work_order && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px]">
                  <strong>Work Order:</strong> {selectedItem.data.work_order.work_order_id} • Worker {selectedItem.data.work_order.worker_id} ({selectedItem.data.work_order.status})
                </div>
              )}
              <div className="pt-2 flex flex-col gap-2">
                <button
                  onClick={() => navigate(`/track?ref=${selectedItem.data.reference_id}`)}
                  className="w-full py-2 rounded-lg bg-primary text-white font-semibold hover:bg-primary-light"
                >
                  Open Full Record & History
                </button>
                <button
                  onClick={() => navigate('/route-optimizer')}
                  className="w-full py-2 rounded-lg bg-secondary text-primary font-semibold hover:bg-secondary-hover"
                >
                  Assign in Route Optimizer
                </button>
              </div>
            </div>
          ) : selectedItem.type === 'cluster' ? (
            <div className="space-y-3 text-xs">
              <div className="font-mono font-bold text-accent">{selectedItem.data.cluster_id}</div>
              <div className="font-bold text-sm text-primary">{selectedItem.data.title}</div>
              <div className="text-muted">{selectedItem.data.citizen_reports_count} citizen reports in cluster</div>
              <div className="space-y-1.5 max-h-60 overflow-y-auto">
                {selectedItem.data.complaints?.map((c: any) => (
                  <div key={c.reference_id} className="p-2 rounded bg-background border border-border">
                    <span className="font-mono font-bold text-accent">{c.reference_id}</span>: {c.description}
                  </div>
                ))}
              </div>
            </div>
          ) : selectedItem.type === 'building' ? (
            <div className="space-y-2 text-xs">
              <div className="font-mono font-bold text-accent">{selectedItem.data.building_id}</div>
              <div className="font-bold text-sm text-primary">{selectedItem.data.name}</div>
              <div>Category: <strong className="capitalize">{selectedItem.data.category}</strong></div>
              <div>Height: <strong>{selectedItem.data.height_m}m</strong> ({selectedItem.data.height_source})</div>
            </div>
          ) : (
            <div className="space-y-2 text-xs">
              <div className="font-mono font-bold text-emerald-700">{selectedItem.data.worker_id}</div>
              <div className="font-bold text-sm text-primary">{selectedItem.data.name}</div>
              <div className="capitalize">Department: <strong>{selectedItem.data.department}</strong></div>
              <div className="p-2 rounded bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                Position Source: <strong>{selectedItem.data.position_source}</strong> (prototype simulation)
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
