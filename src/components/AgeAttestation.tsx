"use client";

import { AgeGate } from "@/illustrations/AgeGate";
import { CheckField } from "./ui/Field";

export const ATTESTATION_ROLE = { HOST: "host", GUEST: "guest", OPEN_HOST: "openHost", OPEN_GUEST: "openGuest" } as const;
type AttestationRole = (typeof ATTESTATION_ROLE)[keyof typeof ATTESTATION_ROLE];

const INTRO: Record<AttestationRole, string> = {
  [ATTESTATION_ROLE.HOST]: "An 18+ room unlocks adult prompts and the Couples (Bold) deck. Everyone who joins is asked to confirm their age too, and this can't be changed once the room exists.",
  [ATTESTATION_ROLE.GUEST]: "This is an 18+ room. Its prompts include adult themes, so everyone in it has to confirm they are 18 or older.",
  [ATTESTATION_ROLE.OPEN_HOST]: "An open room lets strangers ask to play with you, so only adults can open one, and everyone who joins is asked to confirm their age too. This can't be changed once the room exists.",
  [ATTESTATION_ROLE.OPEN_GUEST]: "This room is open to strangers, so everyone in it has to confirm they are 18 or older.",
};

type Props = { role: AttestationRole; checked: boolean; onChange: (checked: boolean) => void; error?: string | null };

/** The age confirmation. It is a self-declaration, not age verification, and the copy says so. */
export function AgeAttestation({ role, checked, onChange, error }: Props) {
  return (
    <section aria-labelledby="age-attestation-title" className="card grid items-center gap-4 p-4 sm:grid-cols-[7rem_1fr] sm:p-5">
      <AgeGate className="mx-auto max-w-24 sm:max-w-none" />
      <div className="grid gap-2">
        <h2 id="age-attestation-title" className="font-display text-xl font-bold">
          Adults only
        </h2>
        <p className="text-muted">{INTRO[role]}</p>
        <CheckField label="I confirm that I am 18 or older" checked={checked} onChange={onChange} error={error} />
        <p className="text-sm text-muted">This is a self-declaration. We don&apos;t verify anyone&apos;s age.</p>
      </div>
    </section>
  );
}
