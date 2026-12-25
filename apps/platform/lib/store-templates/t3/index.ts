import { blocksTemplate } from "./blocks";
import type { StoreTemplate } from "../types";
import { dawnTemplate } from "./dawn";
import { mistTemplate } from "./mist";
import { quiltTemplate } from "./quilt";
import { shelfTemplate } from "./shelf";

export const T3_TEMPLATES: StoreTemplate[] = [dawnTemplate, mistTemplate, shelfTemplate, quiltTemplate, blocksTemplate];
