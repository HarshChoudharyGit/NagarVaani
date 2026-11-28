import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Route as RouteIcon, Users, MapPin, Play, CheckCircle2, AlertTriangle,
  Clock, Navigation, Upload, Check, Box, RefreshCw, Wrench
} from 'lucide-react';
import { api } from '../services/api';

const ROUTE_COLORS = ['#183A35', '#D18A48', '#2563EB', '#9333EA', '#059669'];

export const RouteOptimizerPage: React.FC = () => {
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState<'officer' | 'worker'>('officer');

  // Officer State
  const [department, setDepartment] = useState<string>('all');
  const [workers, setWorkers] = useState<any[]>([]);
  const [selectedWorkerIds, setSelectedWorkerIds] = useState<string[]>([]);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [selectedComplaintIds, setSelectedComplaintIds] = useState<string[]>([]);
  const [optimization, setOptimization] = useState<any>(null);
  const [optimizing, setOptimizing] = useState(false);
  const [approving, setApproving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Worker View State
  const [activeWorkerId, setActiveWorkerId] = useState<string>('W001');
  const [workerTasks, setWorkerTasks] = useState<any[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const loadOfficerData = async () => {
    try {
      const [wList, cList] = await Promise.all([
        api.getWorkers(department),
        api.getComplaints(),
      ]);
      setWorkers(wList);
      setSelectedWorkerIds(wList.map((w: any) => w.worker_id));
      const pending = cList.filter((c: any) => c.status !== 'Resolved');
      setComplaints(pending);
      setSelectedComplaintIds(pending.filter((c: any) => c.latitude != null).map((c: any) => c.reference_id));
    } catch (e: any) {
      setNotice(`Error loading data: ${e.message}`);
    }
  };

  useEffect(() => {
    loadOfficerData();
  }, [department]);

  const loadWorkerTasks = async (wId: string) => {
    setLoadingTasks(true);
    try {
      const res = await api.getWorkerTasks(wId);
      setWorkerTasks(res.tasks || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingTasks(false);
    }
  };

  useEffect(() => {
    if (viewMode === 'worker') {
      loadWorkerTasks(activeWorkerId);
    }
  }, [viewMode, activeWorkerId]);

  // Initialize Leaflet Map
  useEffect(() => {
    if (viewMode !== 'officer' || !mapContainerRef.current) return;
    if (!mapRef.current) {
      mapRef.current = L.map(mapContainerRef.current).setView([25.4484, 81.8340], 13);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(mapRef.current);
      layerGroupRef.current = L.layerGroup().addTo(mapRef.current);
    }
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, [viewMode]);

  // Render Markers & Optimized Routes on Leaflet
  useEffect(() => {
    if (!mapRef.current || !layerGroupRef.current) return;
    const lg = layerGroupRef.current;
    lg.clearLayers();

    // Complaint markers
    complaints.forEach((c) => {
      if (c.latitude == null || c.longitude == null) return;
      const isUrgent = c.priority === 'urgent' || c.priority === 'high';
      L.circleMarker([c.latitude, c.longitude], {
        radius: 7,
        color: isUrgent ? '#DC2626' : '#183A35',
        fillColor: isUrgent ? '#EF4444' : '#D18A48',
        fillOpacity: 0.9,
        weight: 2,
      })
        .bindPopup(`<b>${c.reference_id}</b><br/>${c.category} (${c.priority})<br/>${c.landmark || c.area || ''}`)
        .addTo(lg);
    });

    // Worker depots
    workers.forEach((w) => {
      L.circleMarker([w.start_lat, w.start_lng], {
        radius: 6,
        color: '#183A35',
        fillColor: '#10B981',
        fillOpacity: 0.9,
        weight: 2,
      })
        .bindPopup(`<b>Depot: ${w.name}</b> (${w.worker_id})<br/>${w.department} [Simulated]`)
        .addTo(lg);
    });

    // Optimized route polylines
    if (optimization?.routes) {
      optimization.routes.forEach((route: any, idx: number) => {
        const color = ROUTE_COLORS[idx % ROUTE_COLORS.length];
        if (route.geometry?.coordinates) {
          const latlngs = route.geometry.coordinates.map(([lng, lat]: [number, number]) => [lat, lng] as [number, number]);
          L.polyline(latlngs, { color, weight: 4, opacity: 0.85 }).addTo(lg);
        }
        route.stops?.forEach((stop: any) => {
          L.marker([stop.latitude, stop.longitude], {
            icon: L.divIcon({
              className: 'custom-stop-badge',
              html: `<div style="background:${color};color:#fff;border-radius:9999px;width:22px;height:22px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.3)">${stop.sequence}</div>`,
              iconSize: [22, 22],
              iconAnchor: [11, 11],
            }),
          })
            .bindPopup(`<b>Stop #${stop.sequence}: ${stop.complaint_id}</b><br/>ETA: ${stop.estimated_arrival}<br/>${stop.reason}`)
            .addTo(lg);
        });
      });
    }
  }, [complaints, workers, optimization]);

  const handleOptimize = async () => {
    setOptimizing(true);
    setNotice(null);
    try {
      const res = await api.optimizeRoutes({
        department,
        worker_ids: selectedWorkerIds,
        complaint_ids: selectedComplaintIds,
        objective: 'priority_and_distance',
      });
      setOptimization(res);
      if (res.status === 'success') {
        setNotice(`Optimized ${res.routes.length} worker route(s) via ${res.optimization_method} (${res.total_distance_km} km total).`);
      } else {
        setNotice(res.note || 'No assignable routes found for current selection.');
      }
    } catch (e: any) {
      setNotice(`Optimization error: ${e.message}`);
    } finally {
      setOptimizing(false);
    }
  };

  const handleApprove = async () => {
    if (!optimization?.optimization_id) return;
    setApproving(true);
    try {
      const res = await api.approveOptimization(optimization.optimization_id);
      setNotice(`Approved ${res.optimization_id}: created ${res.work_orders_created.length} simulated work order(s).`);
      await loadOfficerData();
    } catch (e: any) {
      setNotice(`Approve failed: ${e.message}`);
    } finally {
      setApproving(false);
    }
  };

  const handleWorkerAction = async (workOrderId: string, status: string, note?: string) => {
    try {
      await api.updateWorkOrder(workOrderId, { status, completion_note: note });
      await loadWorkerTasks(activeWorkerId);
    } catch (e: any) {
      setNotice(`Update failed: ${e.message}`);
    }
  };

  const handleAfterPhotoUpload = async (refId: string, file?: File) => {
    if (!file) return;
    try {
      await api.uploadEvidence(refId, file, 'after_work', `worker:${activeWorkerId}`, 'Resolution evidence uploaded by field worker');
      await loadWorkerTasks(activeWorkerId);
      setNotice(`After-work photo uploaded for ${refId}. Status set to Awaiting Verification.`);
    } catch (e: any) {
      setNotice(`Upload failed: ${e.message}`);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-secondary text-primary text-xs font-semibold mb-2">
            <RouteIcon className="w-3.5 h-3.5 text-accent" />
            <span>Module A: Smart Routing Optimizer (OR-Tools + OSRM)</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-primary font-['Manrope']">
            Field-Worker Route Optimizer
          </h1>
          <p className="text-xs sm:text-sm text-muted">
            Two-stage department eligibility matching and priority-weighted multi-stop route planning.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white border border-border p-1 rounded-xl self-start">
          <button
            onClick={() => setViewMode('officer')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              viewMode === 'officer' ? 'bg-primary text-white' : 'text-charcoal hover:bg-secondary/50'
            }`}
          >
            Municipal Officer
          </button>
          <button
            onClick={() => setViewMode('worker')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              viewMode === 'worker' ? 'bg-primary text-white' : 'text-charcoal hover:bg-secondary/50'
            }`}
          >
            Field Worker View
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-secondary/60 border border-secondary text-primary text-xs flex items-center justify-between">
          <span>{notice}</span>
          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-900">
            Simulated Dispatch
          </span>
        </div>
      )}

      {viewMode === 'officer' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Control Panel */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white border border-border rounded-2xl p-5 space-y-4 shadow-xs">
              <div>
                <label className="block text-xs font-bold text-primary uppercase tracking-wider mb-1.5">
                  1. Department Selector
                </label>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-border rounded-xl bg-background/50"
                >
                  <option value="all">All Departments</option>
                  <option value="sanitation">Sanitation & Drainage</option>
                  <option value="electrical">Electrical (Streetlights)</option>
                  <option value="roads">Roads / PWD (Potholes)</option>
                  <option value="water">Water Department</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-primary uppercase tracking-wider mb-1.5">
                  2. Available Workers ({selectedWorkerIds.length}/{workers.length})
                </label>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {workers.map((w) => (
                    <label key={w.worker_id} className="flex items-center gap-2 p-2 rounded-lg bg-background border border-border text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedWorkerIds.includes(w.worker_id)}
                        onChange={(e) =>
                          setSelectedWorkerIds((prev) =>
                            e.target.checked ? [...prev, w.worker_id] : prev.filter((id) => id !== w.worker_id)
                          )
                        }
                      />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-primary truncate">{w.name} ({w.worker_id})</div>
                        <div className="text-[10px] text-muted capitalize">{w.department} • Simulated depot</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-primary uppercase tracking-wider mb-1.5">
                  3. Pending Jobs ({selectedComplaintIds.length} geolocated)
                </label>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {complaints.map((c) => {
                    const hasCoords = c.latitude != null && c.longitude != null;
                    return (
                      <label
                        key={c.reference_id}
                        className={`flex items-start gap-2 p-2 rounded-lg border text-xs ${
                          hasCoords ? 'bg-background border-border cursor-pointer' : 'bg-amber-50 border-amber-200 opacity-75'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!hasCoords}
                          checked={selectedComplaintIds.includes(c.reference_id)}
                          onChange={(e) =>
                            setSelectedComplaintIds((prev) =>
                              e.target.checked ? [...prev, c.reference_id] : prev.filter((id) => id !== c.reference_id)
                            )
                          }
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono font-bold text-accent">{c.reference_id}</span>
                            <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-secondary text-primary">
                              {c.priority}
                            </span>
                          </div>
                          <div className="text-[11px] text-charcoal truncate">{c.category} — {c.landmark || c.area || 'No landmark'}</div>
                          {!hasCoords && <div className="text-[10px] text-amber-700">Missing GPS — flagged for manual fix</div>}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <button
                onClick={handleOptimize}
                disabled={optimizing || selectedComplaintIds.length === 0 || selectedWorkerIds.length === 0}
                className="w-full py-2.5 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-primary-light disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {optimizing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 text-accent" />}
                <span>{optimizing ? 'Optimizing Routes...' : 'Optimize Route'}</span>
              </button>
            </div>
          </div>

          {/* Right Map + Route Cards */}
          <div className="lg:col-span-8 space-y-4">
            <div className="bg-white border border-border rounded-2xl p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-primary uppercase tracking-wider flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-accent" />
                  <span>Interactive Route & Complaint Map</span>
                </span>
                <button
                  onClick={() => navigate('/digital-twin')}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-secondary text-primary text-xs font-semibold hover:bg-secondary-hover"
                >
                  <Box className="w-3.5 h-3.5 text-accent" />
                  <span>Open in 3D Digital Twin</span>
                </button>
              </div>
              <div ref={mapContainerRef} className="w-full h-80 rounded-xl border border-border z-0" />
            </div>

            {optimization?.routes && optimization.routes.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between bg-white border border-border p-4 rounded-2xl">
                  <div className="text-xs space-y-0.5">
                    <div className="font-bold text-primary">
                      Plan {optimization.optimization_id} ({optimization.optimization_method})
                    </div>
                    <div className="text-muted">
                      Total Distance: <strong>{optimization.total_distance_km} km</strong> • Est. Total Time: <strong>{optimization.total_duration_minutes} min</strong>
                    </div>
                  </div>
                  <button
                    onClick={handleApprove}
                    disabled={approving}
                    className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-primary-light flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4 text-accent" />
                    <span>{approving ? 'Approving...' : 'Approve & Assign'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {optimization.routes.map((route: any, idx: number) => {
                    const color = ROUTE_COLORS[idx % ROUTE_COLORS.length];
                    return (
                      <div key={route.worker_id} className="bg-white border border-border rounded-2xl p-4 space-y-3 shadow-xs">
                        <div className="flex items-center justify-between border-b border-border pb-2">
                          <div className="flex items-center gap-2">
                            <span className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
                            <div>
                              <div className="font-bold text-sm text-primary">{route.worker_name} ({route.worker_id})</div>
                              <div className="text-[11px] text-muted capitalize">{route.department} • {route.geometry_source}</div>
                            </div>
                          </div>
                          <div className="text-right text-[11px] font-mono text-primary">
                            <div>{route.estimated_distance_km} km</div>
                            <div className="text-muted">{route.estimated_travel_minutes}m travel + {route.estimated_service_minutes}m work</div>
                          </div>
                        </div>

                        <div className="space-y-2">
                          {route.stops.map((stop: any) => (
                            <div key={stop.complaint_id} className="p-2.5 rounded-xl bg-background border border-border text-xs space-y-1">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-primary">#{stop.sequence} • {stop.complaint_id}</span>
                                <span className="font-mono text-[11px] text-accent font-semibold">ETA {stop.estimated_arrival}</span>
                              </div>
                              <div className="text-charcoal">{stop.category} — {stop.landmark}</div>
                              <div className="text-[11px] text-muted italic">{stop.reason}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Field Worker View */
        <div className="bg-white border border-border rounded-2xl p-6 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
            <div className="flex items-center gap-2">
              <Wrench className="w-5 h-5 text-accent" />
              <h2 className="text-lg font-bold text-primary">Field Worker Task Queue (Simulated)</h2>
            </div>
            <select
              value={activeWorkerId}
              onChange={(e) => setActiveWorkerId(e.target.value)}
              className="text-xs px-3 py-2 border border-border rounded-xl bg-background"
            >
              {workers.map((w) => (
                <option key={w.worker_id} value={w.worker_id}>
                  {w.name} ({w.worker_id} — {w.department})
                </option>
              ))}
            </select>
          </div>

          {loadingTasks ? (
            <div className="text-xs text-muted py-6 text-center">Loading assigned tasks...</div>
          ) : workerTasks.length === 0 ? (
            <div className="text-xs text-muted py-8 text-center">
              No approved work orders assigned to {activeWorkerId} yet. Use the Municipal Officer view to optimize and approve a route first.
            </div>
          ) : (
            <div className="space-y-3">
              {workerTasks.map((task) => (
                <div key={task.work_order_id} className="p-4 rounded-xl bg-background border border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-primary text-white font-bold">Stop #{task.sequence}</span>
                      <span className="font-mono font-bold text-accent">{task.complaint.reference_id}</span>
                      <span className="px-2 py-0.5 rounded bg-secondary text-primary font-semibold uppercase text-[10px]">
                        {task.status}
                      </span>
                    </div>
                    <div className="font-bold text-sm text-primary">{task.complaint.category} — {task.complaint.landmark || task.complaint.area}</div>
                    <div className="text-muted">{task.complaint.description}</div>
                    <div className="text-[11px] text-muted flex items-center gap-1">
                      <Clock className="w-3 h-3 text-accent" />
                      <span>Estimated Arrival: {task.estimated_arrival || 'Scheduled'}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {task.complaint.latitude && (
                      <a
                        href={`https://www.openstreetmap.org/?mlat=${task.complaint.latitude}&mlon=${task.complaint.longitude}#map=17/${task.complaint.latitude}/${task.complaint.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-white border border-border text-xs font-semibold text-primary hover:bg-secondary/40 inline-flex items-center gap-1"
                      >
                        <Navigation className="w-3.5 h-3.5 text-accent" />
                        <span>Navigate</span>
                      </a>
                    )}
                    <button
                      onClick={() => handleWorkerAction(task.work_order_id, 'in_progress', 'Field worker started site inspection')}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
                    >
                      Start Work
                    </button>
                    <label className="px-3 py-1.5 rounded-lg bg-secondary text-primary text-xs font-semibold hover:bg-secondary-hover cursor-pointer inline-flex items-center gap-1">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload After-Photo</span>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp"
                        className="hidden"
                        onChange={(e) => handleAfterPhotoUpload(task.complaint.reference_id, e.target.files?.[0])}
                      />
                    </label>
                    <button
                      onClick={() => handleWorkerAction(task.work_order_id, 'resolved', 'Issue resolved and verified')}
                      className="px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary-light inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark Completed</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
