"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/icons/icons";
import { joinHref } from "./constants";
import { codeProblem, extractRoomCode } from "./join";

/** A code box on the landing page that carries the code to the join page. */
export function QuickJoin() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const problem = codeProblem(code);
        setError(problem);
        if (!problem) router.push(joinHref(code));
      }}
      className="grid w-full max-w-sm gap-3 text-left sm:grid-cols-[1fr_auto] sm:items-end"
    >
      <TextField
        label="Have a room code?"
        value={code}
        onValueChange={(value) => setCode(extractRoomCode(value))}
        error={error}
        placeholder="K7M2QX"
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        maxLength={200}
        className="text-center font-mono text-xl font-bold tracking-[0.25em] uppercase"
      />
      <Button type="submit" icon={<Icon icon={ICON.ARROW_RIGHT} />} className="flex-row-reverse">
        Join
      </Button>
    </form>
  );
}
