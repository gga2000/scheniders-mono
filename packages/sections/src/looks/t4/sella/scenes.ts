import type { AisleScene } from "./aisles";

const photo = (name: string) => ({
  image_url: `/example-products/looks/t4_sella/aisle-${name}.webp`,
  wide_image_url: `/example-products/looks/t4_sella/aisle-${name}-wide.webp`,
});

/** The colour each kind of goods is photographed on, and the photos of it. */
export const SCENES: AisleScene[] = [
  { match: "خضرة، خضروات، خضار، فواكه، فاكهة، vegetables, fruit, سەوزە، میوە", ...photo("fresh"), tone: "#f23a12", text: "light" },
  { match: "ألبان، حليب، أجبان، بيض، dairy, milk, eggs, شیر، هێلکە", ...photo("dairy"), tone: "#a3c8e2", text: "dark" },
  { match: "خبز، صمون، معجنات، مخبز، bread, bakery, نان", ...photo("bread"), tone: "#b45c17", text: "light" },
  { match: "مؤونة، مواد غذائية، بقوليات، حبوب، بهارات، pantry, grains, بەقاڵی", ...photo("pantry"), tone: "#ffb30a", text: "dark" },
  { match: "مشروبات، عصائر، عصير، drinks, juice, خواردنەوە", ...photo("drinks"), tone: "#d32a59", text: "light" },
  { match: "منظفات، تنظيف، cleaning, پاککەرەوە", ...photo("cleaning"), tone: "#ac86da", text: "dark" },
];
