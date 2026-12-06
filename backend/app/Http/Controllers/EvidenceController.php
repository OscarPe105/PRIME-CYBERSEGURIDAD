<?php

namespace App\Http\Controllers;

use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class EvidenceController extends Controller
{
    /** Tipos de contenido (detectados con finfo) aceptados para cada extensión. */
    private const CONTENT_TYPES = [
        'txt' => ['text/plain'],
        'json' => ['application/json', 'text/plain'],
        'png' => ['image/png'],
        'pdf' => ['application/pdf'],
    ];

    public function __construct(private readonly AuditLogger $audit) {}

    public function evidence(Request $request, int $id): array
    {
        abort_unless(DB::table('findings')->find($id), 404);
        $request->validate(['file' => [
            'required', 'file', 'max:2048', 'extensions:txt,json,png,pdf',
            function (string $attribute, mixed $value, \Closure $fail) {
                if ($value->getSize() === 0) {
                    $fail('El archivo está vacío.');

                    return;
                }
                // El contenido real debe corresponder a la extensión declarada (p. ej. un .png que es texto no pasa).
                $allowed = self::CONTENT_TYPES[strtolower($value->getClientOriginalExtension())] ?? [];
                $detected = (new \finfo(FILEINFO_MIME_TYPE))->file($value->getRealPath());
                if (! in_array($detected, $allowed, true)) {
                    $fail('El contenido del archivo no corresponde a un TXT, JSON, PNG o PDF válido.');
                }
            },
        ]], ['file.extensions' => 'Solo se aceptan archivos TXT, JSON, PNG o PDF.', 'file.max' => 'El archivo supera 2 MB.']);
        $file = $request->file('file');
        $path = $file->store('evidence', 'local');
        $evidenceId = DB::table('evidence_files')->insertGetId([
            'finding_id' => $id,
            'uploaded_by' => Auth::id(),
            'path' => $path,
            'name' => mb_substr(basename($file->getClientOriginalName()), 0, 200),
            'sha256' => hash_file('sha256', $file->getRealPath()),
            'size' => $file->getSize(),
            'created_at' => now(),
        ]);
        $this->audit->record('evidence_uploaded', ['finding' => $id, 'evidence' => $evidenceId]);

        return ['id' => $evidenceId];
    }

    /** Quién puede retirar una evidencia: quien la subió o un administrador, y solo antes del cierre. */
    public static function canDelete(object $evidence, object $finding): bool
    {
        $user = Auth::user();

        return $user
            && $finding->status !== 'mitigado'
            && ((int) $evidence->uploaded_by === (int) $user->id || $user->role === 'administrador');
    }

    /**
     * Retira una evidencia subida por error. Se borra el archivo, pero la auditoría conserva
     * nombre, huella SHA256, tamaño y autor, para que el retiro quede trazable.
     */
    public function destroy(int $id, int $evidenceId): array
    {
        DB::transaction(function () use ($id, $evidenceId) {
            $finding = DB::table('findings')->where('id', $id)->lockForUpdate()->first();
            $evidence = DB::table('evidence_files')->where('id', $evidenceId)->where('finding_id', $id)->first();
            abort_unless($finding && $evidence, 404);
            abort_if($finding->status === 'mitigado', 409, 'El hallazgo ya fue cerrado: la evidencia revisada no se puede eliminar.');
            abort_unless(self::canDelete($evidence, $finding), 403, 'Solo quien subió la evidencia o un administrador puede eliminarla.');

            DB::table('evidence_files')->where('id', $evidenceId)->delete();
            $this->audit->record('evidence_deleted', [
                'finding' => $id,
                'evidence' => $evidenceId,
                'name' => $evidence->name,
                'sha256' => $evidence->sha256,
                'size' => $evidence->size,
                'uploaded_by' => $evidence->uploaded_by,
            ]);
            Storage::disk('local')->delete($evidence->path);
        });

        return ['deleted' => true];
    }

    public function download(int $id): StreamedResponse
    {
        $evidence = DB::table('evidence_files')->find($id);
        abort_unless($evidence, 404);

        return Storage::disk('local')->download($evidence->path, $evidence->name, ['X-Content-Type-Options' => 'nosniff']);
    }
}
