import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'

export type Close = () => void
type Props = { title: string; close?: Close; children: ReactNode }

export function Modal({title, close, children}: Props) {
  return <Dialog.Root open onOpenChange={open => { if (!open) close?.() }}>
    <Dialog.Portal>
      <Dialog.Overlay className="shade"/>
      <Dialog.Content className="modal" aria-describedby={undefined}>
        <div className="modal-head">
          <Dialog.Title>{title}</Dialog.Title>
          {close && <Dialog.Close aria-label="Close"><X size={19}/></Dialog.Close>}
        </div>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
