import React, { useState, useEffect, useCallback } from 'react';
import { Building2, X, Loader2, Folder, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '../supabaseClient';
import { BASE_URL } from '../utils/api';

const ShareToLabModal = ({
  isOpen,
  onClose,
  itemType = 'report', // 'report' | 'draft' | 'paper'
  defaultTitle = '',
  summary = '',
  content = '',
  metadata = {},
}) => {
  const [labs, setLabs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedLabId, setSelectedLabId] = useState('');
  const [title, setTitle] = useState(defaultTitle);
  const [folderName, setFolderName] = useState('General');

  useEffect(() => {
    setTitle(defaultTitle);
  }, [defaultTitle, isOpen]);

  const loadLabs = useCallback(async () => {
    if (!isOpen) return;
    setLoading(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetch(`${BASE_URL}/api/research-lab/my-labs`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      const list = data.labs || [];
      setLabs(list);
      if (list.length > 0) {
        setSelectedLabId((prev) => prev || list[0].id);
      }
    } catch {
      // Quiet fail
    } finally {
      setLoading(false);
    }
  }, [isOpen]);

  useEffect(() => {
    loadLabs();
  }, [loadLabs]);

  const handleShare = async (e) => {
    e.preventDefault();
    if (!selectedLabId || !title.trim() || submitting) return;
    setSubmitting(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Please sign in first.');

      const res = await fetch(`${BASE_URL}/api/research-lab/${selectedLabId}/items`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          item_type: itemType,
          folder_name: folderName.trim() || 'General',
          title: title.trim(),
          summary: summary || content.slice(0, 260),
          content,
          metadata,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not share to Research Lab.');

      const labName = labs.find((l) => l.id === selectedLabId)?.name || 'Research Lab';
      toast.success(`Shared to "${labName}" (${folderName.trim() || 'General'})!`);
      onClose();
    } catch (err) {
      toast.error(err.message || 'Failed to share to Research Lab.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[10010] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-5 sm:p-6 space-y-4 text-[#171717]"
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#315CFF] flex items-center justify-center">
              <Building2 size={17} />
            </div>
            <div>
              <h3 className="text-sm font-black">Share to Research Lab</h3>
              <p className="text-[11px] text-slate-500">Teammates &amp; advisors can read and leave feedback.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
            <Loader2 size={20} className="animate-spin text-[#315CFF]" />
            <span>Loading your Research Labs...</span>
          </div>
        ) : labs.length === 0 ? (
          <div className="py-4 text-center space-y-3">
            <p className="text-xs text-slate-600 leading-relaxed">
              You aren&apos;t a member of a Research Lab yet. Ask a professor/lead for an invite link or open <strong>Research Lab</strong> from the sidebar.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleShare} className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">
                Destination Lab
              </label>
              <select
                value={selectedLabId}
                onChange={(e) => setSelectedLabId(e.target.value)}
                className="w-full px-3 py-2.5 bg-[#FAFAF8] border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-[#315CFF]"
              >
                {labs.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.active_members}/{l.seat_limit} seats)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">
                Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Literature Synthesis on Heat Corridors"
                className="w-full px-3 py-2.5 bg-[#FAFAF8] border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:border-[#315CFF]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1">
                <Folder size={12} /> Folder / Chapter
              </label>
              <input
                type="text"
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                placeholder="General"
                className="w-full px-3 py-2.5 bg-[#FAFAF8] border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:border-[#315CFF]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !title.trim()}
                className="px-4 py-2 rounded-xl bg-[#315CFF] hover:bg-[#2547d0] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {submitting ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                <span>{submitting ? 'Sharing...' : 'Share to Lab'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default ShareToLabModal;
