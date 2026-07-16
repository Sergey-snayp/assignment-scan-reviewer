import { useState, FormEvent } from 'react';

interface Props {
  onSubmit: (url: string) => void;
  disabled: boolean;
}

export function RepositoryForm({ onSubmit, disabled }: Props) {
  const [url, setUrl] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (url.trim()) onSubmit(url.trim());
  };

  return (
    <form className="form" onSubmit={handleSubmit}>
      <input
        type="url"
        placeholder="https://github.com/owner/repo"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        disabled={disabled}
        required
      />
      <button type="submit" disabled={disabled || !url.trim()}>
        Scan
      </button>
    </form>
  );
}
