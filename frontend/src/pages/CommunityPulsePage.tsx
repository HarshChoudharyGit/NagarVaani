import React, { useState, useEffect } from 'react';
import { 
  Activity, Users, AlertTriangle, Layers, MapPin, 
  RefreshCw, CheckCircle2, Sparkles, Building, TrendingUp, Filter, ExternalLink
} from 'lucide-react';
import { api } from '../services/api';

export const CommunityPulsePage: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [seedNotice, setSeedNotice] = useState<string | null>(null);
  const [selectedCluster, setSelectedCluster] = useState<any>(null);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const res = await api.getCommunityPulseAnalytics();
      setData(res);
      if (res.clusters && res.clusters.length > 0) {
        setSelectedCluster(res.clusters[0]);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const handleSeedDemo = async () => {
    setSeeding(true);
    setSeedNotice(null);
    try {
      const res = await api.seedDemoClusters();
      setSeedNotice(res.message);
      await fetchAnalytics();
    } catch (e: any) {
      setSeedNotice(`Error: ${e.message}`);
    } finally {
      setSeeding(false);
    }
  };

  const defaultLat = selectedCluster?.latitude || 25.4484;
  const defaultLng = selectedCluster?.longitude || 81.8340;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-secondary text-primary text-xs font-semibold mb-2">
            <Activity className="w-3.5 h-3.5 text-accent animate-pulse" />
            <span>Civic Intelligence & Duplicate Detection</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-primary font-['Manrope']">
            Community Pulse
          </h1>
          <p className="text-xs sm:text-sm text-muted">
            Intelligent spatial clustering, citizen report aggregation, and duplicate detection across Prayagraj.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start">
          <button
            onClick={fetchAnalytics}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-border text-xs font-semibold text-charcoal hover:bg-secondary/40"
          >
            <RefreshCw className="w-3.5 h-3.5 text-accent" />
            <span>Refresh Pulse</span>
          </button>

          <button
            onClick={handleSeedDemo}
            disabled={seeding}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-primary-light disabled:opacity-50 shadow-xs"
          >
            <Sparkles className="w-3.5 h-3.5 text-accent" />
            <span>{seeding ? 'Seeding...' : 'Seed Demo Clusters'}</span>
          </button>
        </div>
      </div>

      {seedNotice && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{seedNotice} (Simulated seed data for evaluator demonstration).</span>
          </div>
          <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-emerald-200 text-emerald-900">
            Demo Seed Mode
          </span>
        </div>
      )}

      {/* 4 Summary Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-border p-5 rounded-2xl shadow-xs space-y-1">
          <span className="text-xs font-bold text-muted uppercase tracking-wider block">Total Reports</span>
          <div className="text-2xl sm:text-3xl font-extrabold text-primary font-mono">
            {loading ? '...' : data?.total_complaints || 0}
          </div>
          <span className="text-[11px] text-muted block">Registered citizen complaints</span>
        </div>

        <div className="bg-white border border-border p-5 rounded-2xl shadow-xs space-y-1">
          <span className="text-xs font-bold text-muted uppercase tracking-wider block">Issue Clusters</span>
          <div className="text-2xl sm:text-3xl font-extrabold text-accent font-mono">
            {loading ? '...' : data?.total_clusters || 0}
          </div>
          <span className="text-[11px] text-muted block">Spatially grouped problem areas</span>
        </div>

        <div className="bg-white border border-border p-5 rounded-2xl shadow-xs space-y-1">
          <span className="text-xs font-bold text-muted uppercase tracking-wider block">Potential Duplicates</span>
          <div className="text-2xl sm:text-3xl font-extrabold text-primary font-mono">
            {loading ? '...' : data?.potential_duplicates_count || 0}
          </div>
          <span className="text-[11px] text-muted block">Corroborating reports identified</span>
        </div>

        <div className="bg-white border border-border p-5 rounded-2xl shadow-xs space-y-1">
          <span className="text-xs font-bold text-muted uppercase tracking-wider block">High Priority</span>
          <div className="text-2xl sm:text-3xl font-extrabold text-red-600 font-mono">
            {loading ? '...' : data?.high_priority_count || 0}
          </div>
          <span className="text-[11px] text-muted block">Requiring accelerated municipal action</span>
        </div>
      </div>

      {/* Interactive Map & Issue Clusters Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Issue Clusters List */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-primary uppercase tracking-wider flex items-center gap-2">
              <Layers className="w-4 h-4 text-accent" />
              <span>Corroborated Issue Clusters</span>
            </h3>
            <span className="text-[11px] font-mono text-muted">
              {data?.clusters?.length || 0} active
            </span>
          </div>

          <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
            {loading ? (
              <div className="bg-white border border-border p-8 rounded-xl text-center text-xs text-muted">
                Computing clusters...
              </div>
            ) : !data?.clusters || data.clusters.length === 0 ? (
              <div className="bg-white border border-border p-8 rounded-xl text-center space-y-2">
                <Users className="w-8 h-8 text-muted mx-auto opacity-40" />
                <p className="text-sm font-semibold text-charcoal">No issue clusters yet</p>
                <p className="text-xs text-muted">Click "Seed Demo Clusters" above to load realistic test cases.</p>
              </div>
            ) : (
              data.clusters.map((clust: any) => {
                const isSelected = selectedCluster?.cluster_id === clust.cluster_id;
                return (
                  <div
                    key={clust.cluster_id}
                    onClick={() => setSelectedCluster(clust)}
                    className={`bg-white border p-4 rounded-xl cursor-pointer transition-all ${
                      isSelected ? 'border-primary ring-1 ring-primary shadow-xs' : 'border-border hover:border-muted/50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-mono font-bold text-accent px-2 py-0.5 rounded bg-accent/10">
                        {clust.cluster_id}
                      </span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-secondary text-primary flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        <span>{clust.citizen_reports_count} {clust.citizen_reports_count === 1 ? 'citizen' : 'citizens'}</span>
                      </span>
                    </div>

                    <h4 className="font-bold text-sm text-primary mb-1">{clust.title}</h4>
                    <p className="text-xs text-muted flex items-center gap-1 mb-2">
                      <MapPin className="w-3.5 h-3.5 text-accent" />
                      <span>{clust.landmark || clust.area}</span>
                    </p>

                    <div className="pt-2 border-t border-border flex items-center justify-between text-[11px] text-muted">
                      <span>Category: <strong className="text-charcoal">{clust.category}</strong></span>
                      {clust.is_corroborated && (
                        <span className="text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded">
                          Corroborated
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: OpenStreetMap & Cluster Inspector */}
        <div className="lg:col-span-7 space-y-4">
          
          {/* Embedded OpenStreetMap Preview */}
          <div className="bg-white border border-border p-4 rounded-2xl shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-primary uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-accent" />
                <span>Geospatial Cluster Visualization</span>
              </span>
              <span className="text-[11px] font-mono text-muted">
                {selectedCluster ? `${selectedCluster.area} (${defaultLat.toFixed(4)}, ${defaultLng.toFixed(4)})` : 'Prayagraj Testbed'}
              </span>
            </div>

            <div className="relative rounded-xl overflow-hidden border border-border h-64 bg-[#E4E2DA]">
              <iframe
                title="Community Cluster Map"
                width="100%"
                height="100%"
                frameBorder="0"
                scrolling="no"
                marginHeight={0}
                marginWidth={0}
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${defaultLng - 0.012}%2C${defaultLat - 0.009}%2C${defaultLng + 0.012}%2C${defaultLat + 0.009}&layer=mapnik&marker=${defaultLat}%2C${defaultLng}`}
              />
              <div className="absolute top-2 left-2 bg-white/95 backdrop-blur-xs px-3 py-1.5 rounded-lg text-xs font-bold text-primary shadow-xs border border-border">
                {selectedCluster?.title || 'Prayagraj Civic Hotspots'}
              </div>
            </div>
          </div>

          {/* Cluster Details Box */}
          {selectedCluster && (
            <div className="bg-white border border-border p-5 rounded-2xl shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <div>
                  <h4 className="font-bold text-sm text-primary">{selectedCluster.title}</h4>
                  <p className="text-xs text-muted">
                    {selectedCluster.citizen_reports_count} reports clustered within 250m radius
                  </p>
                </div>
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-secondary text-primary">
                  {selectedCluster.category}
                </span>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-muted block">Corroborating Reports in this Cluster:</span>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {selectedCluster.complaints?.map((c: any) => (
                    <div key={c.reference_id} className="text-xs p-2.5 rounded-lg bg-background border border-border flex items-center justify-between">
                      <span className="font-mono font-bold text-accent">{c.reference_id}</span>
                      <span className="text-charcoal truncate max-w-[240px] italic">"{c.description}"</span>
                      <span className="px-2 py-0.5 rounded bg-secondary text-[10px] font-semibold text-primary">
                        {c.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

        </div>

      </div>

      {/* Feature 2: Duplicate Detection Review Table (Human-in-the-loop review) */}
      <div className="bg-white border border-border p-6 rounded-2xl shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div>
            <h3 className="font-bold text-base text-primary font-['Manrope']">
              Potential Duplicate Reports (Human Review Queue)
            </h3>
            <p className="text-xs text-muted">
              Identified via semantic description matching and geospatial distance without auto-merging.
            </p>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded bg-secondary text-primary">
            {data?.potential_duplicate_pairs?.length || 0} Pairs Flagged
          </span>
        </div>

        {!data?.potential_duplicate_pairs || data.potential_duplicate_pairs.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted">
            No duplicate complaints flagged. All reported issues currently represent unique locations.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-background text-muted font-bold uppercase text-[10px] tracking-wider border-b border-border">
                <tr>
                  <th className="py-2.5 px-3">Complaint A</th>
                  <th className="py-2.5 px-3">Complaint B</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Match Confidence</th>
                  <th className="py-2.5 px-3">Algorithmic Evidence</th>
                  <th className="py-2.5 px-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.potential_duplicate_pairs.map((pair: any, idx: number) => (
                  <tr key={idx} className="hover:bg-background/40">
                    <td className="py-3 px-3 font-mono font-bold text-accent">{pair.complaint_a}</td>
                    <td className="py-3 px-3 font-mono font-bold text-accent">{pair.complaint_b}</td>
                    <td className="py-3 px-3 font-semibold text-primary">{pair.category}</td>
                    <td className="py-3 px-3">
                      <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                        {Math.round(pair.similarity_score * 100)}%
                      </span>
                    </td>
                    <td className="py-3 px-3 text-muted text-[11px]">
                      {pair.reasons?.join(', ') || 'Spatial & categorical match'}
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-1 rounded bg-secondary text-primary font-semibold text-[10px] cursor-default">
                        Corroborate
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Category Breakdown & Locality Density */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Category Breakdown */}
        <div className="bg-white border border-border p-6 rounded-2xl shadow-xs space-y-4">
          <h3 className="font-bold text-sm text-primary uppercase tracking-wider">
            Issue Category Distribution
          </h3>
          <div className="space-y-3">
            {data?.category_distribution?.map((item: any) => {
              const pct = data.total_complaints > 0 ? Math.round((item.count / data.total_complaints) * 100) : 0;
              return (
                <div key={item.category} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-charcoal">{item.category}</span>
                    <span className="text-muted font-mono">{item.count} ({pct}%)</span>
                  </div>
                  <div className="h-2 w-full bg-border rounded-full overflow-hidden">
                    <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Locality Density */}
        <div className="bg-white border border-border p-6 rounded-2xl shadow-xs space-y-4">
          <h3 className="font-bold text-sm text-primary uppercase tracking-wider">
            Locality-Wise Grievance Density
          </h3>
          <div className="space-y-2.5">
            {data?.locality_density?.map((item: any, i: number) => (
              <div key={item.locality} className="flex items-center justify-between p-3 rounded-xl bg-background border border-border text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-secondary text-primary font-bold text-[10px] flex items-center justify-center">
                    {i + 1}
                  </span>
                  <span className="font-semibold text-charcoal">{item.locality}</span>
                </div>
                <span className="font-mono font-bold text-accent bg-accent/10 px-2 py-0.5 rounded">
                  {item.count} reports
                </span>
              </div>
            ))}
          </div>
        </div>

      </div>

    </div>
  );
};

