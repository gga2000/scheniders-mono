/** Column widths of the products list: shared by its heading row and its rows, so a name always sits over its column. */
export const LIST_ROW = "flex items-center gap-4 px-4";

export const LIST_COLUMN = {
    drag: "w-6 shrink-0",
    select: "w-7 shrink-0",
    photo: "w-14 shrink-0 sm:w-10",
    name: "min-w-0 flex-1",
    stock: "hidden w-[132px] shrink-0 flex-col items-center sm:flex",
    price: "hidden w-[112px] shrink-0 flex-col items-end md:flex",
    margin: "hidden w-[60px] shrink-0 flex-col items-end lg:flex",
    sold: "hidden w-[60px] shrink-0 flex-col items-end lg:flex",
    revenue: "hidden w-[116px] shrink-0 flex-col items-end lg:flex",
    visibility: "hidden w-9 shrink-0 justify-center xl:flex",
    actions: "flex w-9 shrink-0 justify-center",
} as const;
