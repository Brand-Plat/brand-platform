import type { ProductInfo } from '@/components/product/dialogs/types';
import type { SizeChart } from '@/components/product/types';

const COLUMN = 100;

function ChartTable({ title, note, pictures, columns, rows }: SizeChart['sections'][number]) {
  return (
    <section>
      <h3>{title}</h3>
      {note && <p>{note}</p>}
      <div className="size-chart">
        <table aria-label={title} style={{ minWidth: columns.length * COLUMN }}>
          <thead>
            {pictures && (
              <tr>
                {pictures.map((src, i) => (
                  <td key={columns[i]}>{src && <img draggable={false} alt="" src={src} width={60} height={60} />}</td>
                ))}
              </tr>
            )}
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.join(' ')}>
                {row.map((cell, i) => (
                  <td key={columns[i]}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** The size guide: which product it is for, then its tables. */
export function SizeGuide({ chart, product }: { chart: SizeChart; product: ProductInfo }) {
  return (
    <div className="size-guide">
      <h2>Size guide</h2>
      <section>
        <h3 className="size-guide__for">Find your size for</h3>
        <div className="size-guide__product">
          {product.image && <img draggable={false} alt={product.imageAlt} src={product.image} />}
          <div>
            <strong>{product.brand}</strong>
            <strong>{product.name}</strong>
            {product.colour && (
              <p>
                Colour: <strong>{product.colour}</strong>
              </p>
            )}
          </div>
        </div>
      </section>
      {chart.sections.map((section) => (
        <ChartTable key={section.title} {...section} />
      ))}
    </div>
  );
}
