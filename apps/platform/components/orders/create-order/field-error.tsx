import type { ReactNode } from "react";

type Field = "phone" | "secondary_phone" | "customer_name" | "city" | "address_details" | "items" | "taken_by";

const errorId = (field: Field) => `create-order-${field}-error`;

/** Ties a New order field to its error line, for a screen reader. */
export function describedByError(field: Field, error: string | undefined): { "aria-describedby"?: string } {
    return error ? { "aria-describedby": errorId(field) } : {};
}

/** The same, for a field that also carries "this is wrong" (not a button). */
export function invalidField(field: Field, error: string | undefined): { "aria-invalid"?: true; "aria-describedby"?: string } {
    return error ? { "aria-invalid": true, ...describedByError(field, error) } : {};
}

/** The line that says what is wrong with a field; read out as it appears. */
export function FieldError({ field, error, className = "field-error-text", children }: {
    field: Field;
    error: string | undefined;
    className?: string;
    /** Drawn in place of the plain error text. */
    children?: ReactNode;
}) {
    if (!error) return null;
    return <p id={errorId(field)} role="alert" className={className}>{children ?? error}</p>;
}
