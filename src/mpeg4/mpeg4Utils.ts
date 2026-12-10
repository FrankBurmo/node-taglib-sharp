import Mpeg4BoxHeader from "./mpeg4BoxHeader";
import {UnsupportedFormatError} from "../errors";

/**
 * Collection of utilities for interacting with MPEG4 files.
 * @internal
 */
export default class Mpeg4Utils {
    public static readonly MAX_NESTING_DEPTH = 128;

    public static checkDepth(depth: number): void {
        if (depth > Mpeg4Utils.MAX_NESTING_DEPTH) {
            throw new UnsupportedFormatError("MPEG-4 box nesting exceeds 128 levels");
        }
    }

    /**
     * Adds a parent to the end of an existing list of parents.
     * @param parents A {@link Mpeg4BoxHeader[]} object containing an existing list of parents.
     * @param current A {@link Mpeg4BoxHeader} object to add to the list.
     * @returns Mpeg4BoxHeader[] List of parents, including the added header.
     */
    public static addParent(parents: Mpeg4BoxHeader[] | undefined, current: Mpeg4BoxHeader): Mpeg4BoxHeader[] {
        const boxes: Mpeg4BoxHeader[] = [];

        if (parents) {
            boxes.push(...parents);
        }

        boxes.push(current);

        return boxes;
    }
}
