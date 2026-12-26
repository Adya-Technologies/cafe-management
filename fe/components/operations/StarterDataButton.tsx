'use client';

import { useState } from 'react';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';

interface StarterDataButtonProps {
    label: string;
    message: string;
    disabled?: boolean;
    /** Adds the data and reports the outcome; must not throw. */
    onConfirm: () => Promise<void>;
}

/** Fills a branch from the built-in Nepal cafe catalogue, after a confirmation. */
export default function StarterDataButton({ label, message, disabled, onConfirm }: StarterDataButtonProps) {
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);

    const confirm = async () => {
        if (busy) return;
        setBusy(true);
        await onConfirm();
        setBusy(false);
        setOpen(false);
    };

    return (
        <>
            <Button size="sm" variant="outline" className="min-h-10" disabled={disabled} onClick={() => setOpen(true)}>
                {label}
            </Button>
            <Modal isOpen={open} onClose={() => setOpen(false)} title={`${label}?`} size="sm" theme="light">
                <p className="mb-6 text-sm">{message}</p>
                <div className="flex justify-end gap-2">
                    <Button size="sm" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                    <Button size="sm" isLoading={busy} onClick={() => void confirm()}>Add</Button>
                </div>
            </Modal>
        </>
    );
}
