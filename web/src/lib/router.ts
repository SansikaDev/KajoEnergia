/**
 * Compatibility façade - prefer importing from `@/lib/gaik/pipeline`.
 * Keeps existing API routes stable after the GAIK-module split.
 */
export {
  proposeRouting,
  proposeRoutingWithOptionalLlm,
} from "./gaik/pipeline";
