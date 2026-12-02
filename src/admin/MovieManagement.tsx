import React, { useState, useMemo } from 'react';
import { Movie, MovieStatus } from '../types';
import { useCineverseData } from '../context/CineverseDataContext';
import { isPastCalendarDate } from '../utils/dateTimeFilter';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  Upload,
  X,
  Film,
  ExternalLink,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';

interface MovieFormState {
  id?: string;
  title: string;
  language: 'Tamil' | 'English';
  genre: string;
  duration: string;
  status: MovieStatus;
  poster: string;
  certificate: string;
  director: string;
  castText: string;
  synopsis: string;
  rating: string;
  releaseDate: string;
  trailerUrl: string;
}

const EMPTY_FORM: MovieFormState = {
  title: '',
  language: 'Tamil',
  genre: 'Action / Thriller',
  duration: '2h 30m',
  status: 'NOW SHOWING',
  poster: '',
  certificate: 'U/A',
  director: '',
  castText: '',
  synopsis: '',
  rating: '4.5',
  releaseDate: '',
  trailerUrl: ''
};

export const MovieManagement: React.FC = () => {
  const { movies, addMovie, updateMovie, deleteMovie, uploadPosterFile } = useCineverseData();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MovieStatus>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState<MovieFormState>(EMPTY_FORM);
  const [isUploadingPoster, setIsUploadingPoster] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Movie | null>(null);

  const filteredMovies = useMemo(() => {
    return movies.filter((m) => {
      const matchesStatus = statusFilter === 'ALL' || m.status === statusFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        m.title.toLowerCase().includes(q) ||
        m.genre.toLowerCase().includes(q) ||
        m.director.toLowerCase().includes(q) ||
        m.language.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [movies, searchQuery, statusFilter]);

  const openAddModal = () => {
    setIsEditing(false);
    setForm(EMPTY_FORM);
    setFeedback(null);
    setIsModalOpen(true);
  };

  const openEditModal = (movie: Movie) => {
    setIsEditing(true);
    setForm({
      id: movie.id,
      title: movie.title,
      language: movie.language,
      genre: movie.genre,
      duration: movie.duration,
      status: movie.status,
      poster: movie.poster || '',
      certificate: movie.certificate,
      director: movie.director,
      castText: movie.cast.join(', '),
      synopsis: movie.synopsis,
      rating: movie.rating ? String(movie.rating) : '4.5',
      releaseDate: movie.releaseDate || '',
      trailerUrl: movie.trailerUrl || ''
    });
    setFeedback(null);
    setIsModalOpen(true);
  };

  const handlePosterFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingPoster(true);
    const res = await uploadPosterFile(file);
    setIsUploadingPoster(false);

    if (res.error) {
      setFeedback({ type: 'error', text: `Poster upload failed: ${res.error}` });
    } else if (res.url) {
      setForm((prev) => ({ ...prev, poster: res.url! }));
      setFeedback({ type: 'success', text: 'Poster uploaded successfully.' });
    }
  };

  const handleSaveMovie = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.genre.trim() || !form.duration.trim()) {
      setFeedback({ type: 'error', text: 'Movie title, genre, and duration are required.' });
      return;
    }

    setIsSaving(true);
    const castArray = form.castText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const moviePayload: Omit<Movie, 'id'> & { id?: string } = {
      id: form.id,
      title: form.title.trim(),
      language: form.language,
      genre: form.genre.trim(),
      duration: form.duration.trim(),
      status: form.status,
      poster: form.poster.trim() || null,
      certificate: form.certificate.trim() || 'U/A',
      director: form.director.trim() || 'TBA',
      cast: castArray.length > 0 ? castArray : ['TBA'],
      synopsis: form.synopsis.trim() || 'Coming soon to CINEVERSE screens.',
      rating: form.rating ? parseFloat(form.rating) : 4.5,
      releaseDate: form.releaseDate || undefined,
      trailerUrl: form.trailerUrl.trim() || undefined
    };

    const result = isEditing && form.id
      ? await updateMovie({ ...(moviePayload as Movie), id: form.id })
      : await addMovie(moviePayload);

    setIsSaving(false);

    if (!result.ok) {
      setFeedback({ type: 'error', text: result.error || 'Failed to save movie.' });
      return;
    }

    setIsModalOpen(false);
    setFeedback({
      type: 'success',
      text: isEditing
        ? `"${moviePayload.title}" updated and synced to the public website.`
        : `"${moviePayload.title}" added and published to the public website.`
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await deleteMovie(deleteTarget.id);
    if (res.ok) {
      setFeedback({
        type: 'success',
        text: `"${deleteTarget.title}" removed from catalog.`
      });
    } else {
      setFeedback({ type: 'error', text: res.error || 'Could not delete movie.' });
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif-brand text-2xl font-bold text-white">Movie Management</h2>
          <p className="text-xs text-neutral-400 mt-1">
            Add, edit, upload posters, and toggle status. Updates automatically reflect on the public website.
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-[#D4AF37] to-[#AA820A] text-black font-bold text-xs uppercase tracking-wider rounded-lg shadow-[0_4px_15px_rgba(212,175,55,0.3)] hover:brightness-105 transition-all cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Movie</span>
        </button>
      </div>

      {/* Global Feedback Banner */}
      {feedback && !isModalOpen && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300'
              : 'bg-red-950/40 border-red-500/40 text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Filter Row */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="relative max-w-sm w-full">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search movies by title, genre, director..."
            className="w-full bg-[#0e070a] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg py-2.5 pl-10 pr-4 text-xs text-white placeholder-neutral-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#0e070a] border border-[#3A0715] rounded-lg overflow-x-auto">
          {(['ALL', 'NOW SHOWING', 'BOOKING OPEN', 'COMING SOON'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-[#D4AF37] text-black'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              {st === 'ALL' ? 'All Movies' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Movies Data Table */}
      <div className="bg-[#0e070a] border border-[#3A0715] rounded-xl overflow-hidden">
        {filteredMovies.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Film className="w-8 h-8 text-[#D4AF37] mx-auto opacity-60" />
            <p className="text-sm text-neutral-300 font-medium">No movies match your current filter.</p>
            <button
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('ALL');
              }}
              className="text-xs text-[#D4AF37] hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#3A0715] text-[11px] uppercase tracking-wider text-neutral-400 bg-[#12060a]">
                  <th className="py-3 px-4 font-semibold">Movie</th>
                  <th className="py-3 px-4 font-semibold">Language / Genre</th>
                  <th className="py-3 px-4 font-semibold">Duration</th>
                  <th className="py-3 px-4 font-semibold">Release Date</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3A0715]/40 text-xs">
                {filteredMovies.map((movie) => (
                  <tr key={movie.id} className="hover:bg-[#16080d] transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {movie.poster ? (
                          <img
                            src={movie.poster}
                            alt={movie.title}
                            referrerPolicy="no-referrer"
                            className="w-10 h-14 object-cover rounded border border-[#3A0715] shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-14 bg-[#19090f] border border-dashed border-[#D4AF37]/40 rounded flex items-center justify-center shrink-0">
                            <Film className="w-4 h-4 text-[#D4AF37]" />
                          </div>
                        )}
                        <div>
                          <div className="font-bold text-white text-sm">{movie.title}</div>
                          <div className="text-neutral-400 text-[11px]">
                            Dir: {movie.director} · {movie.certificate}
                          </div>
                          {movie.trailerUrl && (
                            <a
                              href={movie.trailerUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] text-[#D4AF37] hover:underline mt-0.5"
                            >
                              <span>Trailer</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-[#D4AF37] font-semibold">{movie.language}</div>
                      <div className="text-neutral-400">{movie.genre}</div>
                    </td>
                    <td className="py-3 px-4 font-mono-nums text-neutral-300">{movie.duration}</td>
                    <td className="py-3 px-4 font-mono-nums text-neutral-400">
                      {movie.releaseDate && !isPastCalendarDate(movie.releaseDate)
                        ? movie.releaseDate
                        : 'Active Schedule'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wider ${
                          movie.status === 'NOW SHOWING'
                            ? 'text-emerald-400'
                            : movie.status === 'BOOKING OPEN'
                            ? 'text-[#D4AF37]'
                            : 'text-amber-300'
                        }`}
                      >
                        {movie.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => openEditModal(movie)}
                          className="p-2 rounded-lg bg-[#19090f] hover:bg-[#3A0715] text-neutral-300 hover:text-[#D4AF37] border border-[#3A0715] transition-colors cursor-pointer"
                          title="Edit movie"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(movie)}
                          className="p-2 rounded-lg bg-[#19090f] hover:bg-red-950/60 text-neutral-300 hover:text-red-400 border border-[#3A0715] transition-colors cursor-pointer"
                          title="Delete movie"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Movie Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0e070a] border border-[#D4AF37]/50 rounded-2xl max-w-2xl w-full p-6 sm:p-8 my-8 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-[#3A0715] pb-4">
              <div>
                <h3 className="font-serif-brand text-xl font-bold text-white">
                  {isEditing ? 'Edit Movie Details' : 'Add New Movie'}
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Changes synchronize immediately with the public Home & Booking pages.
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg bg-neutral-900 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {feedback && (
              <div
                className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                  feedback.type === 'success'
                    ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                    : 'bg-red-950/40 border-red-500/40 text-red-300'
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{feedback.text}</span>
              </div>
            )}

            <form onSubmit={handleSaveMovie} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-neutral-300 font-semibold uppercase tracking-wider mb-1.5">
                    Movie Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. Coolie"
                    className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-neutral-300 font-semibold uppercase tracking-wider mb-1.5">
                    Language *
                  </label>
                  <select
                    value={form.language}
                    onChange={(e) => setForm({ ...form, language: e.target.value as 'Tamil' | 'English' })}
                    className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white focus:outline-none"
                  >
                    <option value="Tamil">Tamil</option>
                    <option value="English">English</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-300 font-semibold uppercase tracking-wider mb-1.5">
                    Genre *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.genre}
                    onChange={(e) => setForm({ ...form, genre: e.target.value })}
                    placeholder="e.g. Action / Thriller"
                    className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-neutral-300 font-semibold uppercase tracking-wider mb-1.5">
                    Duration *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.duration}
                    onChange={(e) => setForm({ ...form, duration: e.target.value })}
                    placeholder="e.g. 2h 35m"
                    className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-neutral-300 font-semibold uppercase tracking-wider mb-1.5">
                    Release Status *
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as MovieStatus })}
                    className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white focus:outline-none"
                  >
                    <option value="NOW SHOWING">NOW SHOWING</option>
                    <option value="BOOKING OPEN">BOOKING OPEN</option>
                    <option value="COMING SOON">COMING SOON</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-300 font-semibold uppercase tracking-wider mb-1.5">
                    Release Date
                  </label>
                  <input
                    type="date"
                    value={form.releaseDate}
                    onChange={(e) => setForm({ ...form, releaseDate: e.target.value })}
                    className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-neutral-300 font-semibold uppercase tracking-wider mb-1.5">
                    Certificate & Rating
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={form.certificate}
                      onChange={(e) => setForm({ ...form, certificate: e.target.value })}
                      className="flex-1 bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3 py-2.5 text-white focus:outline-none"
                    >
                      <option value="U">U</option>
                      <option value="U/A">U/A</option>
                      <option value="U/A 16+">U/A 16+</option>
                      <option value="A">A</option>
                    </select>
                    <input
                      type="number"
                      step="0.1"
                      min="1"
                      max="5"
                      value={form.rating}
                      onChange={(e) => setForm({ ...form, rating: e.target.value })}
                      className="w-20 bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3 py-2.5 text-white font-mono-nums focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-neutral-300 font-semibold uppercase tracking-wider mb-1.5">
                    Director
                  </label>
                  <input
                    type="text"
                    value={form.director}
                    onChange={(e) => setForm({ ...form, director: e.target.value })}
                    placeholder="e.g. Lokesh Kanagaraj"
                    className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-neutral-300 font-semibold uppercase tracking-wider mb-1.5">
                  Cast Members (Comma Separated)
                </label>
                <input
                  type="text"
                  value={form.castText}
                  onChange={(e) => setForm({ ...form, castText: e.target.value })}
                  placeholder="Actor 1, Actor 2, Actor 3"
                  className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-neutral-300 font-semibold uppercase tracking-wider mb-1.5">
                  Trailer URL (YouTube / Video Link)
                </label>
                <input
                  type="url"
                  value={form.trailerUrl}
                  onChange={(e) => setForm({ ...form, trailerUrl: e.target.value })}
                  placeholder="https://youtube.com/watch?v=..."
                  className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white focus:outline-none"
                />
              </div>

              {/* Poster Upload or URL */}
              <div className="bg-[#150a0f] border border-[#3A0715] rounded-xl p-4 space-y-3">
                <label className="block text-neutral-300 font-semibold uppercase tracking-wider">
                  Movie Poster (Upload to Supabase Storage or Enter URL)
                </label>
                <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                  <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#3A0715] hover:bg-[#520a1e] text-[#D4AF37] border border-[#D4AF37]/40 rounded-lg font-semibold cursor-pointer shrink-0 transition-colors">
                    <Upload className="w-4 h-4" />
                    <span>{isUploadingPoster ? 'Uploading...' : 'Upload Poster'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePosterFileChange}
                      className="hidden"
                      disabled={isUploadingPoster}
                    />
                  </label>
                  <input
                    type="text"
                    value={form.poster}
                    onChange={(e) => setForm({ ...form, poster: e.target.value })}
                    placeholder="https://... or upload image file"
                    className="flex-1 w-full bg-[#0e070a] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3 py-2 text-white focus:outline-none"
                  />
                </div>
                {form.poster && (
                  <div className="flex items-center gap-3 pt-1">
                    <img
                      src={form.poster}
                      alt="Poster preview"
                      referrerPolicy="no-referrer"
                      className="w-12 h-16 object-cover rounded border border-[#D4AF37]/40"
                    />
                    <span className="text-[11px] text-neutral-400 truncate max-w-sm">{form.poster}</span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-neutral-300 font-semibold uppercase tracking-wider mb-1.5">
                  Movie Description / Synopsis
                </label>
                <textarea
                  rows={3}
                  value={form.synopsis}
                  onChange={(e) => setForm({ ...form, synopsis: e.target.value })}
                  placeholder="Enter compelling movie synopsis..."
                  className="w-full bg-[#150a0f] border border-[#3A0715] focus:border-[#D4AF37] rounded-lg px-3.5 py-2.5 text-white focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#3A0715]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-lg bg-neutral-900 text-neutral-300 hover:text-white font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-6 py-2.5 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#AA820A] text-black font-extrabold uppercase tracking-wider cursor-pointer disabled:opacity-60"
                >
                  {isSaving ? 'Saving...' : isEditing ? 'Save Changes' : 'Publish Movie'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0e070a] border border-red-500/40 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-serif-brand text-lg font-bold text-white">Delete Movie?</h3>
            <p className="text-xs text-neutral-300 leading-relaxed">
              Are you sure you want to remove <strong className="text-[#D4AF37]">{deleteTarget.title}</strong>?
              This will also remove scheduled shows for this movie from the public booking portal.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg bg-neutral-900 text-neutral-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
