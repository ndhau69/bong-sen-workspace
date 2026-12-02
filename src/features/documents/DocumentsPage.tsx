import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Link2,
  Pencil,
  Search,
  Trash2,
  Upload,
  X
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthContext'
import { formatDateTime, formatFileSize } from '@/lib/formatters'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { toast } from 'sonner'
import type {
  CaseDocument,
  Customer,
  DocumentAccessScope,
  DocumentFolder,
  DriveFolderLink,
  ServiceCase
} from '@/types/database'

interface DocExtended extends CaseDocument {
  customer?: { company_name: string } | null
  service_case?: { case_code: string } | null
}

interface DriveTreeItem extends DriveFolderLink {
  children: DriveTreeItem[]
}

export function DocumentsPage() {
  const { profile } = useAuth()
  const queryClient = useQueryClient()

  // ==================== BỘ THƯ MỤC HYPERLINK GOOGLE DRIVE ====================
  const [driveSearch, setDriveSearch] = useState('')
  const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({})
  const [driveDialogOpen, setDriveDialogOpen] = useState(false)
  const [editingDriveLink, setEditingDriveLink] = useState<DriveFolderLink | null>(null)
  const [driveForm, setDriveForm] = useState({
    parent_id: '',
    name: '',
    drive_url: ''
  })
  const [deleteDriveTarget, setDeleteDriveTarget] = useState<DriveFolderLink | null>(null)

  const { data: driveLinks = [], isLoading: loadingDriveLinks } = useQuery({
    queryKey: ['drive-folder-links'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('drive_folder_links')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true })
      if (error) throw error
      return (data || []) as DriveFolderLink[]
    }
  })

  const driveTree = useMemo(() => {
    const q = driveSearch.trim().toLowerCase()
    const nodeMap = new Map<string, DriveTreeItem>()
    for (const item of driveLinks) {
      nodeMap.set(item.id, { ...item, children: [] })
    }
    const roots: DriveTreeItem[] = []
    for (const item of driveLinks) {
      const node = nodeMap.get(item.id)!
      if (item.parent_id && nodeMap.has(item.parent_id)) {
        nodeMap.get(item.parent_id)!.children.push(node)
      } else {
        roots.push(node)
      }
    }

    if (!q) return roots

    const filterTree = (nodes: DriveTreeItem[]): DriveTreeItem[] => {
      const out: DriveTreeItem[] = []
      for (const n of nodes) {
        const filteredChildren = filterTree(n.children)
        if (n.name.toLowerCase().includes(q) || filteredChildren.length > 0) {
          out.push({ ...n, children: filteredChildren })
        }
      }
      return out
    }
    return filterTree(roots)
  }, [driveLinks, driveSearch])

  const openAddDriveLink = (parentId = '') => {
    setEditingDriveLink(null)
    setDriveForm({
      parent_id: parentId || driveLinks[0]?.id || '',
      name: '',
      drive_url: ''
    })
    setDriveDialogOpen(true)
  }

  const openEditDriveLink = (item: DriveFolderLink) => {
    setEditingDriveLink(item)
    setDriveForm({
      parent_id: item.parent_id || '',
      name: item.name,
      drive_url: item.drive_url
    })
    setDriveDialogOpen(true)
  }

  const saveDriveLinkMutation = useMutation({
    mutationFn: async () => {
      const name = driveForm.name.trim()
      const url = driveForm.drive_url.trim()
      if (!name) throw new Error('Vui lòng nhập tên thư mục')
      if (!/^https?:\/\//i.test(url)) throw new Error('Vui lòng nhập đường dẫn Google Drive hợp lệ (https://...)')

      if (editingDriveLink) {
        const { error } = await supabase
          .from('drive_folder_links')
          .update({
            parent_id: driveForm.parent_id || null,
            name,
            drive_url: url
          })
          .eq('id', editingDriveLink.id)
        if (error) throw error
      } else {
        const siblings = driveLinks.filter((l) => (l.parent_id || '') === (driveForm.parent_id || ''))
        const maxOrder = siblings.reduce((m, s) => Math.max(m, s.sort_order), 0)
        const { error } = await supabase.from('drive_folder_links').insert({
          parent_id: driveForm.parent_id || null,
          name,
          drive_url: url,
          sort_order: maxOrder + 1
        })
        if (error) throw error
      }
    },
    onSuccess: () => {
      toast.success(editingDriveLink ? 'Đã cập nhật link thư mục Drive' : 'Đã thêm thư mục Drive')
      setDriveDialogOpen(false)
      setEditingDriveLink(null)
      queryClient.invalidateQueries({ queryKey: ['drive-folder-links'] })
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const deleteDriveLinkMutation = useMutation({
    mutationFn: async (item: DriveFolderLink) => {
      const { error } = await supabase.from('drive_folder_links').delete().eq('id', item.id)
      if (error) throw error
      return item
    },
    onSuccess: (item) => {
      toast.success(`Đã xóa lối tắt "${item.name}"`)
      setDeleteDriveTarget(null)
      queryClient.invalidateQueries({ queryKey: ['drive-folder-links'] })
    },
    onError: (err: Error) => toast.error(err.message)
  })

  const toggleCollapse = (id: string, currentlyExpanded: boolean) => {
    setExpandedOverrides((prev) => ({ ...prev, [id]: !currentlyExpanded }))
  }

  // ==================== KHO TÀI LIỆU MẪU NỘI BỘ ====================
  const [search, setSearch] = useState('')
  const [customerFilter, setCustomerFilter] = useState('all')
  const [folderFilter, setFolderFilter] = useState('all')

  const [folderOpen, setFolderOpen] = useState(false)
  const [folderForm, setFolderForm] = useState({ customer_id: '', case_id: '', name: '' })

  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploadForm, setUploadForm] = useState({
    customer_id: '',
    case_id: '',
    folder_id: '',
    access_scope: 'case_team' as DocumentAccessScope
  })
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)

  const [previewDoc, setPreviewDoc] = useState<{ doc: DocExtended; url: string } | null>(null)
  const [deleteDocTarget, setDeleteDocTarget] = useState<DocExtended | null>(null)
  const [deleteFolderTarget, setDeleteFolderTarget] = useState<DocumentFolder | null>(null)

  const { data: customers = [] } = useQuery({
    queryKey: ['customers-options'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('id, customer_code, company_name')
        .is('deleted_at', null)
        .order('company_name')
      if (error) throw error
      return data as Pick<Customer, 'id' | 'customer_code' | 'company_name'>[]
    }
  })

  const { data: cases = [] } = useQuery({
    queryKey: ['cases-options-docs'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('service_cases')
        .select('id, case_code, customer_id, procedure_name')
        .order('created_at', { ascending: false })
      if (error) throw error
      return data as Pick<ServiceCase, 'id' | 'case_code' | 'customer_id' | 'procedure_name'>[]
    }
  })

  const { data: folders = [] } = useQuery({
    queryKey: ['document-folders'],
    queryFn: async () => {
      const { data, error } = await supabase.from('document_folders').select('*').order('name')
      if (error) throw error
      return data as DocumentFolder[]
    }
  })

  const { data: documents = [], isLoading } = useQuery({
    queryKey: ['all-documents'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('documents')
        .select(
          '*, uploader:profiles(id, full_name), customer:customers(company_name), service_case:service_cases(case_code)'
        )
        .order('created_at', { ascending: false })
      if (error) throw error
      return data as unknown as DocExtended[]
    }
  })

  const createFolderMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('document_folders').insert({
        customer_id: folderForm.customer_id,
        case_id: folderForm.case_id || null,
        name: folderForm.name.trim(),
        created_by: profile?.id
      })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã tạo thư mục tài liệu')
      setFolderOpen(false)
      setFolderForm({ customer_id: '', case_id: '', name: '' })
      queryClient.invalidateQueries({ queryKey: ['document-folders'] })
    },
    onError: (e: Error) => toast.error(e.message)
  })

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedFile) return
    setUploading(true)
    try {
      const safeName = `${Date.now()}_${selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
      const folderOwner = uploadForm.customer_id || 'shared'
      const storagePath = `${folderOwner}/${uploadForm.case_id || 'general'}/${safeName}`

      const { error: upErr } = await supabase.storage.from('case-documents').upload(storagePath, selectedFile)
      if (upErr) throw upErr

      const { error: dbErr } = await supabase.from('documents').insert({
        customer_id: uploadForm.customer_id || null,
        case_id: uploadForm.case_id || null,
        folder_id: uploadForm.folder_id || null,
        file_name: selectedFile.name,
        storage_path: storagePath,
        mime_type: selectedFile.type,
        file_size: selectedFile.size,
        access_scope: uploadForm.access_scope,
        uploaded_by: profile?.id
      })
      if (dbErr) throw dbErr

      toast.success('Upload tài liệu thành công')
      setUploadOpen(false)
      setSelectedFile(null)
      queryClient.invalidateQueries({ queryKey: ['all-documents'] })
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setUploading(false)
    }
  }

  const deleteDocMutation = useMutation({
    mutationFn: async (doc: DocExtended) => {
      if (!doc.storage_path.startsWith('/')) {
        await supabase.storage.from('case-documents').remove([doc.storage_path])
      }
      const { error } = await supabase.from('documents').delete().eq('id', doc.id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Đã xóa tài liệu')
      queryClient.invalidateQueries({ queryKey: ['all-documents'] })
      setDeleteDocTarget(null)
    },
    onError: (e: Error) => toast.error(e.message)
  })

  const deleteFolderMutation = useMutation({
    mutationFn: async (folder: DocumentFolder) => {
      const { error } = await supabase.from('document_folders').delete().eq('id', folder.id)
      if (error) throw error
      return folder
    },
    onSuccess: (folder) => {
      toast.success(`Đã xóa thư mục "${folder.name}"`)
      if (folderFilter === folder.id) setFolderFilter('all')
      queryClient.invalidateQueries({ queryKey: ['document-folders'] })
      queryClient.invalidateQueries({ queryKey: ['all-documents'] })
      setDeleteFolderTarget(null)
    },
    onError: (e: Error) => toast.error(e.message)
  })

  const openPreview = async (doc: DocExtended, download = false) => {
    if (doc.storage_path.startsWith('/')) {
      const baseUrl = import.meta.env.BASE_URL.replace(/\/$/, '')
      const publicUrl = `${baseUrl}${doc.storage_path}`
      if (download) {
        const a = document.createElement('a')
        a.href = publicUrl
        a.download = doc.file_name
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        return
      }
      if (doc.mime_type?.startsWith('image/') || doc.mime_type === 'application/pdf') {
        setPreviewDoc({ doc, url: publicUrl })
      } else {
        window.open(publicUrl, '_blank', 'noopener,noreferrer')
      }
      return
    }

    const { data, error } = await supabase.storage
      .from('case-documents')
      .createSignedUrl(doc.storage_path, 120, download ? { download: doc.file_name } : undefined)
    if (error || !data?.signedUrl) {
      toast.error('Không thể mở tài liệu')
      return
    }
    if (download) {
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
      return
    }
    const isPreviewable = doc.mime_type?.startsWith('image/') || doc.mime_type === 'application/pdf'
    if (isPreviewable) {
      setPreviewDoc({ doc, url: data.signedUrl })
    } else {
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return documents.filter((d) => {
      if (customerFilter !== 'all' && d.customer_id !== customerFilter) return false
      if (folderFilter !== 'all' && d.folder_id !== folderFilter) return false
      if (!q) return true
      return (
        d.file_name.toLowerCase().includes(q) ||
        (d.customer?.company_name || '').toLowerCase().includes(q) ||
        (d.service_case?.case_code || '').toLowerCase().includes(q)
      )
    })
  }, [documents, search, customerFilter, folderFilter])

  const renderDriveTreeNode = (node: DriveTreeItem, depth = 0) => {
    const hasKids = node.children.length > 0
    const isExpanded = driveSearch.trim() ? true : (expandedOverrides[node.id] ?? depth === 0)

    return (
      <div key={node.id}>
        <div
          className="group flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-blue-50/60 transition-colors"
          style={{ paddingLeft: `${depth * 20 + 8}px` }}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {hasKids ? (
              <button
                type="button"
                onClick={() => toggleCollapse(node.id, isExpanded)}
                className="h-5 w-5 flex items-center justify-center rounded text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 shrink-0"
                title={isExpanded ? 'Thu gọn' : 'Mở rộng'}
              >
                {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              </button>
            ) : (
              <span className="w-5 shrink-0" />
            )}

            <a
              href={node.drive_url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 min-w-0 text-xs font-medium text-slate-800 hover:text-primary group/link"
              title={`Mở "${node.name}" trên Google Drive`}
            >
              {hasKids && isExpanded ? (
                <FolderOpen className="h-4 w-4 text-amber-500 shrink-0" />
              ) : (
                <Folder className="h-4 w-4 text-amber-500 shrink-0" />
              )}
              <span className="truncate group-hover/link:underline">{node.name}</span>
              <ExternalLink className="h-3 w-3 text-slate-400 group-hover/link:text-primary shrink-0" />
            </a>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <a
              href={node.drive_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 h-6 text-[11px] font-medium text-primary hover:bg-blue-50 hover:border-blue-300"
            >
              <ExternalLink className="h-3 w-3" />
              Mở Drive
            </a>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-6 w-6 text-slate-500 hover:text-primary"
              title={`Thêm thư mục con dưới "${node.name}"`}
              onClick={() => openAddDriveLink(node.id)}
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-6 w-6 text-slate-500 hover:text-slate-900"
              title="Sửa tên / link Drive"
              onClick={() => openEditDriveLink(node)}
            >
              <Pencil className="h-3 w-3" />
            </Button>
            {node.parent_id && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-6 w-6 text-red-500 hover:bg-red-50"
                title="Xóa lối tắt thư mục"
                onClick={() => setDeleteDriveTarget(node)}
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            )}
          </div>
        </div>

        {hasKids && isExpanded && (
          <div className="border-l border-slate-200/80 ml-4">
            {node.children.map((child) => renderDriveTreeNode(child, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Kho Tài liệu &amp; Thư mục Google Drive</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Cây thư mục liên kết trực tiếp tới Google Drive để mở nhanh đúng thư mục upload, kèm kho tài liệu mẫu nội bộ.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setFolderOpen(true)}>
            <FolderPlus className="h-4 w-4" /> Tạo thư mục nội bộ
          </Button>
          <Button size="sm" onClick={() => setUploadOpen(true)}>
            <Upload className="h-4 w-4" /> Upload tài liệu nội bộ
          </Button>
        </div>
      </div>

      {/* Bộ cây thư mục Hyperlink Google Drive */}
      <Card className="border-blue-200">
        <CardHeader className="py-2 px-3 border-b border-blue-100 bg-blue-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <CardTitle className="text-xs font-semibold text-blue-950 flex items-center gap-1.5">
            <HardDrive className="h-4 w-4 text-primary" />
            Cây thư mục Google Drive (bấm vào tên thư mục để mở thẳng sang Drive và upload)
          </CardTitle>
          <div className="flex items-center gap-2">
            <div className="relative w-48 sm:w-56">
              <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                placeholder="Tìm thư mục Drive..."
                className="pl-8 h-7 text-xs bg-white"
                value={driveSearch}
                onChange={(e) => setDriveSearch(e.target.value)}
              />
            </div>
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs whitespace-nowrap"
              onClick={() => openAddDriveLink()}
            >
              <Link2 className="h-3.5 w-3.5" />
              Thêm link thư mục
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-2.5">
          {loadingDriveLinks ? (
            <div className="py-6 text-center text-xs text-slate-400">Đang tải cây thư mục Google Drive...</div>
          ) : driveTree.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">
              Không có thư mục phù hợp. Bấm "Thêm link thư mục" để gắn đường dẫn Google Drive mới.
            </div>
          ) : (
            <div className="space-y-0.5">{driveTree.map((root) => renderDriveTreeNode(root, 0))}</div>
          )}
        </CardContent>
      </Card>

      {/* Bộ lọc kho nội bộ */}
      <Card>
        <CardContent className="px-2.5 py-1.5 flex flex-wrap items-center gap-1.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              placeholder="Tìm tên file, khách hàng, mã hồ sơ..."
              className="pl-8 h-7 text-xs"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={customerFilter} onValueChange={setCustomerFilter}>
            <SelectTrigger className="h-7 w-full sm:w-auto min-w-[160px] max-w-[260px] whitespace-nowrap gap-1.5 text-xs">
              <SelectValue placeholder="Lọc theo khách hàng" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả khách hàng</SelectItem>
              {customers.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.company_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={folderFilter} onValueChange={setFolderFilter}>
            <SelectTrigger className="h-7 w-full sm:w-auto min-w-[140px] whitespace-nowrap gap-1.5 text-xs">
              <SelectValue placeholder="Thư mục" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả thư mục</SelectItem>
              {folders.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {f.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {folders.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {folders.map((f) => (
            <div
              key={f.id}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                folderFilter === f.id
                  ? 'border-primary bg-blue-50 text-primary'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <button
                type="button"
                onClick={() => setFolderFilter(folderFilter === f.id ? 'all' : f.id)}
                className="inline-flex items-center gap-1.5"
              >
                <Folder className="h-3.5 w-3.5 text-amber-500" />
                {f.name}
              </button>
              <button
                type="button"
                title="Xóa thư mục"
                onClick={() => setDeleteFolderTarget(f)}
                className="ml-0.5 rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <Card className="overflow-hidden">
        <CardHeader className="py-1.5 px-3 border-b border-slate-200 space-y-0">
          <CardTitle className="text-xs font-semibold">Danh sách tài liệu nội bộ ({filtered.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0 max-h-[55vh] overflow-auto">
          <table className="w-full text-xs text-left border-separate border-spacing-0">
            <thead className="text-slate-500 uppercase">
              <tr>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-1.5">Tài liệu</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-1.5">Khách hàng / Hồ sơ</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-1.5">Phạm vi quyền</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-1.5">Người tải lên</th>
                <th className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 px-4 py-1.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="[&>tr>td]:border-b [&>tr>td]:border-slate-100 dark:[&>tr>td]:border-slate-800 [&>tr:last-child>td]:border-b-0">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    Đang tải kho tài liệu...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    Chưa có tài liệu nào phù hợp
                  </td>
                </tr>
              ) : (
                filtered.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-medium text-slate-900">
                        <FileText className="h-4 w-4 text-primary shrink-0" />
                        <span>{d.file_name}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 pl-6">{formatFileSize(d.file_size)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">
                        {d.customer?.company_name || 'Tài liệu chung nội bộ'}
                      </div>
                      <div className="text-primary">
                        {d.service_case?.case_code || (d.customer_id ? 'Tài liệu chung KH' : 'Mẫu / Checklist')}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="outline">{d.access_scope}</Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      <div>{d.uploader?.full_name || '—'}</div>
                      <div className="text-[11px]">{formatDateTime(d.created_at)}</div>
                    </td>
                    <td className="px-4 py-3 text-right space-x-1">
                      <Button size="sm" variant="ghost" onClick={() => openPreview(d, false)}>
                        <Eye className="h-3.5 w-3.5" /> Xem
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => openPreview(d, true)}>
                        <Download className="h-3.5 w-3.5" /> Tải
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Xóa tài liệu"
                        onClick={() => setDeleteDocTarget(d)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-500" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Dialog Thêm / Sửa link thư mục Google Drive */}
      <Dialog open={driveDialogOpen} onOpenChange={setDriveDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingDriveLink ? 'Chỉnh sửa thư mục Google Drive' : 'Thêm link thư mục Google Drive'}
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              saveDriveLinkMutation.mutate()
            }}
            className="space-y-3"
          >
            <div className="space-y-1">
              <Label>Thuộc thư mục cha</Label>
              <Select
                value={driveForm.parent_id || '__ROOT__'}
                onValueChange={(v) => setDriveForm({ ...driveForm, parent_id: v === '__ROOT__' ? '' : v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__ROOT__">-- Cấp gốc --</SelectItem>
                  {driveLinks
                    .filter((l) => l.id !== editingDriveLink?.id)
                    .map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Tên thư mục hiển thị *</Label>
              <Input
                required
                placeholder="VD: CÔNG TY TNHH ABC"
                value={driveForm.name}
                onChange={(e) => setDriveForm({ ...driveForm, name: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Link Google Drive thư mục *</Label>
              <Input
                required
                type="url"
                placeholder="https://drive.google.com/drive/folders/..."
                value={driveForm.drive_url}
                onChange={(e) => setDriveForm({ ...driveForm, drive_url: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDriveDialogOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={saveDriveLinkMutation.isPending}>
                {saveDriveLinkMutation.isPending ? 'Đang lưu...' : 'Lưu thư mục'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteDriveTarget)}
        onOpenChange={(o) => !o && setDeleteDriveTarget(null)}
        title="Xóa lối tắt thư mục Google Drive"
        description={`Bạn có chắc muốn xóa lối tắt "${deleteDriveTarget?.name}" khỏi danh sách? Thư mục gốc trên Google Drive vẫn giữ nguyên.`}
        confirmText="Xóa lối tắt"
        loading={deleteDriveLinkMutation.isPending}
        onConfirm={() => deleteDriveTarget && deleteDriveLinkMutation.mutate(deleteDriveTarget)}
      />

      {/* Dialog Tạo thư mục nội bộ */}
      <Dialog open={folderOpen} onOpenChange={setFolderOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Tạo thư mục tài liệu</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              createFolderMutation.mutate()
            }}
            className="space-y-3"
          >
            <div className="space-y-1">
              <Label>Khách hàng *</Label>
              <Select
                value={folderForm.customer_id}
                onValueChange={(v) => setFolderForm({ ...folderForm, customer_id: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Chọn khách hàng" />
                </SelectTrigger>
                <SelectContent>
                  {customers.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.company_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Tên thư mục *</Label>
              <Input
                required
                placeholder="VD: Hồ sơ pháp lý gốc / Tờ khai thuế 2026"
                value={folderForm.name}
                onChange={(e) => setFolderForm({ ...folderForm, name: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFolderOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={createFolderMutation.isPending || !folderForm.customer_id}>
                Tạo thư mục
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Upload nội bộ */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Upload tài liệu mới</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleUploadSubmit} className="space-y-3">
            <div className="space-y-1">
              <Label>Khách hàng (tùy chọn)</Label>
              <Select
                value={uploadForm.customer_id || '__GENERAL__'}
                onValueChange={(v) =>
                  setUploadForm({ ...uploadForm, customer_id: v === '__GENERAL__' ? '' : v, case_id: '' })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Tài liệu chung nội bộ (không gắn KH)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__GENERAL__">-- Tài liệu chung nội bộ --</SelectItem>
                  {customers.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.company_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Gắn vào hồ sơ (tùy chọn)</Label>
              <Select
                value={uploadForm.case_id}
                onValueChange={(v) => setUploadForm({ ...uploadForm, case_id: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Chọn hồ sơ dịch vụ" />
                </SelectTrigger>
                <SelectContent>
                  {cases
                    .filter((cs) => !uploadForm.customer_id || cs.customer_id === uploadForm.customer_id)
                    .map((cs) => (
                      <SelectItem key={cs.id} value={cs.id}>
                        {cs.case_code} — {cs.procedure_name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Quyền truy cập</Label>
              <Select
                value={uploadForm.access_scope}
                onValueChange={(v) => setUploadForm({ ...uploadForm, access_scope: v as DocumentAccessScope })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="case_team">Nhóm xử lý hồ sơ</SelectItem>
                  <SelectItem value="all_staff">Toàn bộ nhân viên</SelectItem>
                  <SelectItem value="managers_only">Chỉ Quản lý / Admin</SelectItem>
                  <SelectItem value="finance">Phòng Kế toán / Tài chính</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Chọn tệp (PDF, Word, Excel, Ảnh — tối đa 25MB) *</Label>
              <Input
                type="file"
                required
                accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setUploadOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={uploading || !selectedFile}>
                {uploading ? 'Đang tải lên...' : 'Upload'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Preview Ảnh / PDF */}
      <Dialog open={Boolean(previewDoc)} onOpenChange={(o) => !o && setPreviewDoc(null)}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{previewDoc?.doc.file_name}</DialogTitle>
          </DialogHeader>
          {previewDoc && (
            <div className="w-full h-[70vh] bg-slate-100 rounded-lg overflow-hidden flex items-center justify-center">
              {previewDoc.doc.mime_type?.startsWith('image/') ? (
                <img src={previewDoc.url} alt={previewDoc.doc.file_name} className="max-h-full max-w-full object-contain" />
              ) : (
                <iframe src={previewDoc.url} title={previewDoc.doc.file_name} className="w-full h-full border-0" />
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteDocTarget)}
        onOpenChange={(o) => !o && setDeleteDocTarget(null)}
        title="Xác nhận xóa tài liệu"
        description={`Bạn có chắc muốn xóa tài liệu "${deleteDocTarget?.file_name}"?`}
        confirmText="Xóa tài liệu"
        loading={deleteDocMutation.isPending}
        onConfirm={() => deleteDocTarget && deleteDocMutation.mutate(deleteDocTarget)}
      />

      <ConfirmDialog
        open={Boolean(deleteFolderTarget)}
        onOpenChange={(o) => !o && setDeleteFolderTarget(null)}
        title="Xác nhận xóa thư mục"
        description={`Bạn có chắc muốn xóa thư mục "${deleteFolderTarget?.name}"? Các tài liệu bên trong vẫn được giữ lại.`}
        confirmText="Xóa thư mục"
        loading={deleteFolderMutation.isPending}
        onConfirm={() => deleteFolderTarget && deleteFolderMutation.mutate(deleteFolderTarget)}
      />
    </div>
  )
}
