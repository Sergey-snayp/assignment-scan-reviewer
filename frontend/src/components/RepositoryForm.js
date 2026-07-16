import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
export function RepositoryForm({ disabled, onSubmit }) {
    const [url, setUrl] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [validationError, setValidationError] = useState(null);
    const isDisabled = disabled || submitting;
    const handleSubmit = async (e) => {
        e.preventDefault();
        const trimmed = url.trim();
        if (!trimmed) {
            setValidationError('Please enter a repository URL');
            return;
        }
        setValidationError(null);
        setSubmitting(true);
        try {
            await onSubmit(trimmed);
        }
        catch {
            // handled by parent
        }
        finally {
            setSubmitting(false);
        }
    };
    return (_jsxs("form", { onSubmit: handleSubmit, style: { display: 'flex', gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }, children: [_jsxs("div", { style: { flex: 1, minWidth: 250 }, children: [_jsx("input", { type: "text", value: url, onChange: (e) => {
                            setUrl(e.target.value);
                            setValidationError(null);
                        }, placeholder: "https://github.com/owner/repo", disabled: isDisabled, style: {
                            width: '100%',
                            padding: '8px 12px',
                            fontSize: 14,
                            border: '1px solid #ccc',
                            borderRadius: 4,
                            boxSizing: 'border-box',
                        } }), validationError && (_jsx("div", { style: { color: '#d32f2f', fontSize: 12, marginTop: 4 }, children: validationError }))] }), _jsx("button", { type: "submit", disabled: isDisabled, style: {
                    padding: '8px 20px',
                    fontSize: 14,
                    backgroundColor: isDisabled ? '#ccc' : '#1976d2',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 4,
                    cursor: isDisabled ? 'not-allowed' : 'pointer',
                }, children: submitting ? 'Starting…' : 'Scan' })] }));
}
