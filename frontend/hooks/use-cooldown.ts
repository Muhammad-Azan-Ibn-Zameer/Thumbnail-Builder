import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { cooldownTimer } from "@/lib/cooldown";
import {
    readStoredCooldowns,
    writeStoredCooldowns,
} from "@/lib/cooldown-storage";

// Cooldown data flow:
// - The first backend response becomes React Query cache data and is saved to local storage.
// - During in-app navigation, components read the shared query cache immediately; React Query may also refetch it.
// - On a hard refresh, this useEffect hook restores unexpired local-storage records into the new query cache while the backend request runs.
// - When that request succeeds, its response replaces the cached snapshot and is saved to local storage for the next refresh.
// - A 429 also saves its action and expiry immediately, so a refresh before the status request finishes can still restore the UI.
export function useCooldown(){
    const queryClient = useQueryClient();
    const query = useQuery({
        queryKey: ['cooldown'],

        queryFn: async () => {
            const cooldowns = await cooldownTimer();
            // A successful backend response is authoritative for this browser's snapshot.
            writeStoredCooldowns(cooldowns);
            return cooldowns;
        },
        retry: false,
        refetchOnWindowFocus: false,
    });

    useEffect(() => {
        const storedCooldowns = readStoredCooldowns();
        if (storedCooldowns.length === 0) return;

        // Restore persisted UI state only when the in-memory query has no data.
        // The normal query still fetches Redis and replaces this snapshot.
        if (queryClient.getQueryData(['cooldown']) === undefined) {
            queryClient.setQueryData(['cooldown'], storedCooldowns);
        }
    }, [queryClient]);

    useEffect(() => {
        // Keep local storage in sync with cache updates, including expiry cleanup.
        if (query.data !== undefined) {
            writeStoredCooldowns(query.data);
        }
    }, [query.data]);


    return query;
}
