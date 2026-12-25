export interface PhotoScope {
    userId: string;
    tenantId: string;
}

/** Set on this phone while this person's photos wait here, so the app can tell without opening the photo store. */
export const photosWaitingKey = ({ userId, tenantId }: PhotoScope): string => `fermi:photos-waiting:${userId}:${tenantId}`;
