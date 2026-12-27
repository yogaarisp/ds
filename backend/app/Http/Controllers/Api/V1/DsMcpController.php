<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\Transaction;
use App\Models\TransactionItem;
use App\Models\Table;
use App\Models\Customer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DsMcpController extends Controller
{
    public function tools(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => [
                'tools' => [
                    ['name' => 'search_dimsum_products', 'description' => 'Cari menu dimsum & cek stok.'],
                    ['name' => 'create_dimsum_product', 'description' => 'Tambah menu/produk dimsum baru.'],
                    ['name' => 'update_dimsum_product', 'description' => 'Update data atau stok menu dimsum.'],
                    ['name' => 'delete_dimsum_product', 'description' => 'Hapus menu dimsum.'],
                    ['name' => 'list_recent_transactions', 'description' => 'Daftar transaksi pesanan dimsum terbaru.'],
                    ['name' => 'create_dimsum_transaction', 'description' => 'Buat transaksi/pesanan baru.'],
                    ['name' => 'update_transaction_status', 'description' => 'Ubah status transaksi (completed, cancelled, dll).'],
                    ['name' => 'get_table_status', 'description' => 'Cek status meja dimsum.'],
                    ['name' => 'update_table_status', 'description' => 'Ubah status meja (available, occupied, dll).']
                ]
            ]
        ]);
    }

    public function handle(Request $request): JsonResponse
    {
        $method = $request->input('method');
        $id = $request->input('id', 1);

        if ($method === 'initialize') {
            return response()->json([
                'jsonrpc' => '2.0',
                'id' => $id,
                'result' => [
                    'protocolVersion' => '2025-03-26',
                    'capabilities' => ['tools' => ['listChanged' => false]],
                    'serverInfo' => ['name' => 'dimsum-sarang-mcp', 'version' => '2.0.0']
                ]
            ]);
        }

        if ($method === 'tools/list') {
            return response()->json([
                'jsonrpc' => '2.0',
                'id' => $id,
                'result' => [
                    'tools' => [
                        [
                            'name' => 'search_dimsum_products',
                            'description' => 'Cari menu dimsum & cek stok.',
                            'inputSchema' => ['type' => 'object', 'properties' => ['q' => ['type' => 'string']]]
                        ],
                        [
                            'name' => 'create_dimsum_product',
                            'description' => 'Tambah menu dimsum baru.',
                            'inputSchema' => [
                                'type' => 'object',
                                'properties' => [
                                    'name' => ['type' => 'string'],
                                    'price' => ['type' => 'number'],
                                    'stock' => ['type' => 'integer']
                                ],
                                'required' => ['name', 'price']
                            ]
                        ],
                        [
                            'name' => 'update_dimsum_product',
                            'description' => 'Update menu dimsum.',
                            'inputSchema' => [
                                'type' => 'object',
                                'properties' => [
                                    'product_id' => ['type' => 'integer'],
                                    'name' => ['type' => 'string'],
                                    'price' => ['type' => 'number'],
                                    'stock' => ['type' => 'integer']
                                ],
                                'required' => ['product_id']
                            ]
                        ],
                        [
                            'name' => 'delete_dimsum_product',
                            'description' => 'Hapus menu dimsum.',
                            'inputSchema' => [
                                'type' => 'object',
                                'properties' => ['product_id' => ['type' => 'integer']],
                                'required' => ['product_id']
                            ]
                        ],
                        [
                            'name' => 'list_recent_transactions',
                            'description' => 'Daftar transaksi pesanan terbaru.',
                            'inputSchema' => ['type' => 'object', 'properties' => ['status' => ['type' => 'string'], 'limit' => ['type' => 'integer']]]
                        ],
                        [
                            'name' => 'create_dimsum_transaction',
                            'description' => 'Buat transaksi/pesanan dimsum baru.',
                            'inputSchema' => [
                                'type' => 'object',
                                'properties' => [
                                    'customer_name' => ['type' => 'string'],
                                    'table_id' => ['type' => 'integer'],
                                    'order_type' => ['type' => 'string', 'enum' => ['dine_in', 'takeaway', 'delivery']],
                                    'payment_status' => ['type' => 'string', 'enum' => ['unpaid', 'paid', 'dp']],
                                    'notes' => ['type' => 'string'],
                                    'items' => [
                                        'type' => 'array',
                                        'items' => [
                                            'type' => 'object',
                                            'properties' => [
                                                'product_id' => ['type' => 'integer'],
                                                'quantity' => ['type' => 'integer'],
                                                'notes' => ['type' => 'string']
                                            ],
                                            'required' => ['product_id', 'quantity']
                                        ]
                                    ]
                                ],
                                'required' => ['items']
                            ]
                        ],
                        [
                            'name' => 'update_transaction_status',
                            'description' => 'Ubah status transaksi atau status pembayaran.',
                            'inputSchema' => [
                                'type' => 'object',
                                'properties' => [
                                    'transaction_id' => ['type' => 'integer'],
                                    'status' => ['type' => 'string'],
                                    'payment_status' => ['type' => 'string']
                                ],
                                'required' => ['transaction_id']
                            ]
                        ],
                        [
                            'name' => 'get_table_status',
                            'description' => 'Cek status meja dimsum.',
                            'inputSchema' => ['type' => 'object', 'properties' => new \stdClass()]
                        ],
                        [
                            'name' => 'update_table_status',
                            'description' => 'Ubah status meja (available, occupied, reserved).',
                            'inputSchema' => [
                                'type' => 'object',
                                'properties' => [
                                    'table_id' => ['type' => 'integer'],
                                    'status' => ['type' => 'string']
                                ],
                                'required' => ['table_id', 'status']
                            ]
                        ]
                    ]
                ]
            ]);
        }

        if ($method === 'tools/call') {
            $params = $request->input('params', []);
            $toolName = $params['name'] ?? '';
            $args = $params['arguments'] ?? [];

            $output = $this->executeTool($toolName, $args);

            return response()->json([
                'jsonrpc' => '2.0',
                'id' => $id,
                'result' => [
                    'content' => [
                        [
                            'type' => 'text',
                            'text' => is_string($output) ? $output : json_encode($output, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)
                        ]
                    ],
                    'isError' => false
                ]
            ]);
        }

        return response()->json([
            'jsonrpc' => '2.0',
            'id' => $id,
            'error' => ['code' => -32601, 'message' => 'Method not found']
        ], 400);
    }

    public function callToolDirect(Request $request, string $tool): JsonResponse
    {
        $output = $this->executeTool($tool, $request->all());
        return response()->json(['success' => true, 'data' => $output]);
    }

    private function executeTool(string $name, array $args): mixed
    {
        switch ($name) {
            case 'search_dimsum_products':
                $q = $args['q'] ?? '';
                $products = Product::query()
                    ->when($q, fn($query) => $query->where('name', 'like', "%$q%"))
                    ->limit(20)
                    ->get(['id', 'name', 'price', 'stock', 'is_active']);
                return ['products' => $products, 'count' => $products->count()];

            case 'create_dimsum_product':
                $product = Product::create([
                    'name' => $args['name'],
                    'price' => $args['price'] ?? 0,
                    'stock' => $args['stock'] ?? 0,
                    'is_active' => true,
                ]);
                return ['success' => true, 'product' => $product];

            case 'update_dimsum_product':
                $product = Product::findOrFail($args['product_id']);
                $product->update(array_filter([
                    'name' => $args['name'] ?? null,
                    'price' => $args['price'] ?? null,
                    'stock' => $args['stock'] ?? null,
                ]));
                return ['success' => true, 'product' => $product];

            case 'delete_dimsum_product':
                $product = Product::findOrFail($args['product_id']);
                $product->delete();
                return ['success' => true, 'message' => 'Product deleted successfully'];

            case 'list_recent_transactions':
                $limit = (int) ($args['limit'] ?? 10);
                $query = Transaction::query()->with('customer:id,name,phone')->latest();
                if (!empty($args['status'])) {
                    $query->where('status', $args['status']);
                }
                $txs = $query->limit($limit)->get();
                return ['transactions' => $txs, 'count' => $txs->count()];

            case 'create_dimsum_transaction':
                $itemsInput = $args['items'] ?? [];
                if (empty($itemsInput) || !is_array($itemsInput)) {
                    return ['error' => 'items wajib diisi minimal 1 item'];
                }
                return DB::transaction(function () use ($args, $itemsInput) {
                    $subtotal = 0;
                    $resolvedItems = [];
                    foreach ($itemsInput as $row) {
                        $product = Product::findOrFail($row['product_id']);
                        $qty = max(1, (int) ($row['quantity'] ?? 1));
                        $lineTotal = $product->price * $qty;
                        $subtotal += $lineTotal;
                        $resolvedItems[] = [
                            'product' => $product,
                            'quantity' => $qty,
                            'unit_price' => $product->price,
                            'subtotal' => $lineTotal,
                            'notes' => $row['notes'] ?? null,
                        ];
                    }

                    $paymentStatus = $args['payment_status'] ?? 'unpaid';
                    $paidAmount = $paymentStatus === 'paid' ? $subtotal : 0;
                    $remaining = $paymentStatus === 'paid' ? 0 : $subtotal;

                    $tx = Transaction::create([
                        'invoice_number' => 'INV-MCP-' . now()->format('YmdHis') . '-' . rand(100, 999),
                        'customer_name' => $args['customer_name'] ?? 'Guest',
                        'table_id' => $args['table_id'] ?? null,
                        'order_type' => $args['order_type'] ?? (!empty($args['table_id']) ? 'dine_in' : 'takeaway'),
                        'subtotal' => $subtotal,
                        'discount' => 0,
                        'total' => $subtotal,
                        'paid_amount' => $paidAmount,
                        'change_amount' => 0,
                        'remaining_amount' => $remaining,
                        'payment_status' => $paymentStatus,
                        'fully_paid_at' => $paymentStatus === 'paid' ? now() : null,
                        'status' => $args['status'] ?? 'pending',
                        'notes' => $args['notes'] ?? 'Order via MCP',
                    ]);

                    foreach ($resolvedItems as $item) {
                        TransactionItem::create([
                            'transaction_id' => $tx->id,
                            'item_type' => 'product',
                            'product_id' => $item['product']->id,
                            'quantity' => $item['quantity'],
                            'unit_price' => $item['unit_price'],
                            'subtotal' => $item['subtotal'],
                            'notes' => $item['notes'],
                        ]);
                        if (isset($item['product']->stock)) {
                            $item['product']->decrement('stock', $item['quantity']);
                        }
                    }

                    return ['transaction' => $tx->load('items'), 'message' => 'Transaksi berhasil dibuat'];
                });

            case 'update_transaction_status':
                $tx = Transaction::findOrFail($args['transaction_id']);
                $updates = [];
                if (isset($args['status'])) {
                    $updates['status'] = $args['status'];
                }
                if (isset($args['payment_status'])) {
                    $updates['payment_status'] = $args['payment_status'];
                    if ($args['payment_status'] === 'paid') {
                        $updates['paid_amount'] = $tx->total;
                        $updates['remaining_amount'] = 0;
                        $updates['fully_paid_at'] = now();
                    }
                }
                $tx->update($updates);
                return ['transaction' => $tx->fresh(), 'message' => 'Status transaksi diperbarui'];

            case 'get_table_status':
                $tables = Table::all(['id', 'name', 'status', 'capacity']);
                return ['tables' => $tables];

            case 'update_table_status':
                $table = Table::findOrFail($args['table_id']);
                $table->update(['status' => $args['status']]);
                return ['table' => $table->fresh(), 'message' => 'Status meja diperbarui'];

            default:
                return ['error' => "Tool '$name' not found."];
        }
    }
}
