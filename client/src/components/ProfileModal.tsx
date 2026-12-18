import { useState, type FormEvent } from 'react'
import { AuthSessionExpiredError, type AuthUser } from '../services/auth'
import { updateProfile } from '../services/users'
import Avatar from './Avatar'

const URL_REGEX = /^https?:\/\/[^\s/$.?#].[^\s]*$/i

interface ProfileModalProps {
  user: AuthUser
  onClose: () => void
  onUpdated: (user: AuthUser) => void
  onSessionExpired: () => void
}

export default function ProfileModal({
  user,
  onClose,
  onUpdated,
  onSessionExpired,
}: ProfileModalProps) {
  const [name, setName] = useState(user.name)
  const [bio, setBio] = useState(user.bio || '')
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || '')
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)

    const trimmedName = name.trim()
    const trimmedBio = bio.trim()
    const trimmedAvatar = avatarUrl.trim()

    if (trimmedName.length < 2 || trimmedName.length > 60) {
      setError('Name must be between 2 and 60 characters.')
      return
    }

    if (trimmedBio.length > 160) {
      setError('Bio cannot exceed 160 characters.')
      return
    }

    if (trimmedAvatar && !URL_REGEX.test(trimmedAvatar)) {
      setError('Avatar URL must start with http:// or https://.')
      return
    }

    setIsSaving(true)
    try {
      const response = await updateProfile({
        name: trimmedName,
        bio: trimmedBio,
        avatarUrl: trimmedAvatar,
      })
      onUpdated(response.user)
      onClose()
    } catch (err) {
      if (err instanceof AuthSessionExpiredError) {
        onSessionExpired()
        return
      }
      setError(err instanceof Error ? err.message : 'Failed to update profile.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 px-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <h2 id="profile-modal-title" className="text-lg font-bold text-white">
            Edit Profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg px-2 py-1 text-sm text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            Close
          </button>
        </div>

        <div className="mb-5 flex items-center gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
          <Avatar
            name={name || user.name}
            avatarUrl={avatarUrl.trim() || undefined}
            isOnline={user.isOnline}
            size="lg"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">
              {name.trim() || user.name}
            </p>
            <p className="truncate text-xs text-slate-400">{user.email}</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="profile-name"
              className="mb-1.5 block text-sm font-medium text-slate-300"
            >
              Display name
            </label>
            <input
              id="profile-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="profile-bio"
                className="text-sm font-medium text-slate-300"
              >
                Bio
              </label>
              <span className="text-xs text-slate-500">{bio.length}/160</span>
            </div>
            <textarea
              id="profile-bio"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={160}
              placeholder="Tell people a little about yourself..."
              className="w-full resize-none rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="profile-avatar"
              className="mb-1.5 block text-sm font-medium text-slate-300"
            >
              Avatar image URL
            </label>
            <input
              id="profile-avatar"
              type="url"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://example.com/avatar.jpg"
              className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="cursor-pointer rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
