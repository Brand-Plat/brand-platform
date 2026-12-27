import CategoryLink from '@/components/listing/category-link';
import type { TreeNode } from '@/lib/data/types';
import { keyed } from '@/lib/utils/keyed';

/** The categories around a listing, one list inside the other; the ones with nothing in them are grey. */
export function CategoryTree({ nodes }: { nodes: TreeNode[] }) {
  return (
    <ul className="category-tree" role="list">
      {keyed(nodes, (node) => node.name).map(({ key, item: node }) => (
        <li key={key} aria-hidden={(node.disabled && !node.current && !node.children) || undefined}>
          {node.current ? (
            <span className="category-tree__here" aria-current="page">
              {node.name}
            </span>
          ) : node.disabled ? (
            <span className="category-tree__off">{node.name}</span>
          ) : (
            <CategoryLink href={node.href!}>{node.name}</CategoryLink>
          )}
          {node.children && <CategoryTree nodes={node.children} />}
        </li>
      ))}
    </ul>
  );
}
