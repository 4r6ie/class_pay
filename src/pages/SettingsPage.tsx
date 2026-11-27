import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';


import { User, Shield, Download, Upload, Database, AlertCircle, CheckCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

const profileSchema = z.object({
  full_name: z.string().min(1, 'Full name is required'),
  email: z.string().email('Invalid email'),
});

const passwordSchema = z.object({
  current_password: z.string().min(1, 'Current password is required'),
  new_password: z.string().min(8, 'Password must be at least 8 characters'),
  confirm_password: z.string().min(1, 'Please confirm your password'),
}).refine(data => data.new_password === data.confirm_password, {
  message: 'Passwords do not match',
  path: ['confirm_password'],
});

type ProfileForm = z.infer<typeof profileSchema>;
type PasswordForm = z.infer<typeof passwordSchema>;

export function SettingsPage() {
  const { user, profile, updateProfile, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'data' | 'about'>('profile');
  const [saving, setSaving] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);

  const profileForm = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      full_name: profile?.full_name || '',
      email: user?.email || '',
    },
  });

  const passwordForm = useForm<PasswordForm>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      current_password: '',
      new_password: '',
      confirm_password: '',
    },
  });

  const handleProfileSubmit = async (data: ProfileForm) => {
    setSaving(true);
    try {
      const { error } = await updateProfile({ full_name: data.full_name });
      if (error) throw error;
      alert('Profile updated successfully');
    } catch (err) {
      console.error('Error updating profile:', err);
      alert('Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (data: PasswordForm) => {
    setChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: data.new_password,
      });
      if (error) throw error;
      passwordForm.reset();
      alert('Password changed successfully');
    } catch (err) {
      console.error('Error changing password:', err);
      alert('Failed to change password');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleExportAll = async () => {
    setExporting(true);
    try {
      const [
        { data: students },
        { data: activities },
        { data: studentDues },
        { data: payments },
        { data: reversals },
      ] = await Promise.all([
        supabase.from('students').select('*'),
        supabase.from('collection_activities').select('*'),
        supabase.from('student_dues').select('*'),
        supabase.from('payments').select('*'),
        supabase.from('payment_reversals').select('*'),
      ]);

      const exportData = {
        exported_at: new Date().toISOString(),
        version: '1.0',
        students: students || [],
        activities: activities || [],
        student_dues: studentDues || [],
        payments: payments || [],
        reversals: reversals || [],
      };

      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `classpay_backup_${new Date().toISOString().split('T')[0]}.json`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (err) {
      console.error('Error exporting data:', err);
      alert('Failed to export data');
    } finally {
      setExporting(false);
    }
  };

  const handleImport = async () => {
    if (!importFile) return;
    setImporting(true);
    try {
      const text = await importFile.text();
      const data = JSON.parse(text);

      // Validate import data structure
      if (!data.students || !data.activities || !data.student_dues || !data.payments) {
        throw new Error('Invalid backup file format');
      }

      const confirmImport = confirm(
        'This will import data and may overwrite existing records. ' +
        'Are you sure you want to continue?'
      );
      if (!confirmImport) return;

      // Import in order to maintain referential integrity
      // Note: In production, you'd want more sophisticated merge logic
      for (const student of data.students) {
        await supabase.from('students').upsert(student, { onConflict: 'id' });
      }
      for (const activity of data.activities) {
        await supabase.from('collection_activities').upsert(activity, { onConflict: 'id' });
      }
      for (const due of data.student_dues) {
        await supabase.from('student_dues').upsert(due, { onConflict: 'id' });
      }
      for (const payment of data.payments) {
        await supabase.from('payments').upsert(payment, { onConflict: 'id' });
      }
      for (const reversal of data.reversals) {
        await supabase.from('payment_reversals').upsert(reversal, { onConflict: 'id' });
      }

      alert('Data imported successfully. Please refresh the page.');
    } catch (err) {
      console.error('Error importing data:', err);
      alert('Failed to import data: ' + (err as Error).message);
    } finally {
      setImporting(false);
      setImportFile(null);
    }
  };

  const handleSignOut = async () => {
    await signOut();
  };

  const tabs = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'security', label: 'Security', icon: Shield },
    { id: 'data', label: 'Data Management', icon: Database },
    { id: 'about', label: 'About', icon: CheckCircle },
  ];

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="text-gray-500">Manage your account and application settings</p>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="flex gap-8" aria-label="Settings tabs">
          {tabs.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                  isActive
                    ? 'border-primary-600 text-primary-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <Icon className="h-5 w-5" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Profile Tab */}
      {activeTab === 'profile' && (
        <Card>
          <CardHeader>
            <CardTitle>Profile Information</CardTitle>
            <CardDescription>Update your personal information</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={profileForm.handleSubmit(handleProfileSubmit)} className="space-y-4">
              <Input
                label="Full Name"
                {...profileForm.register('full_name')}
                error={profileForm.formState.errors.full_name?.message}
              />
              <Input
                label="Email"
                type="email"
                {...profileForm.register('email')}
                disabled
                helperText="Email cannot be changed. Contact administrator if needed."
              />
              <div className="flex justify-end">
                <Button type="submit" loading={saving}>
                  Save Changes
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Security Tab */}
      {activeTab === 'security' && (
        <Card>
          <CardHeader>
            <CardTitle>Change Password</CardTitle>
            <CardDescription>Update your account password</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={passwordForm.handleSubmit(handlePasswordSubmit)} className="space-y-4">
              <Input
                label="Current Password"
                type="password"
                {...passwordForm.register('current_password')}
                error={passwordForm.formState.errors.current_password?.message}
              />
              <Input
                label="New Password"
                type="password"
                {...passwordForm.register('new_password')}
                error={passwordForm.formState.errors.new_password?.message}
              />
              <Input
                label="Confirm New Password"
                type="password"
                {...passwordForm.register('confirm_password')}
                error={passwordForm.formState.errors.confirm_password?.message}
              />
              <div className="flex justify-end">
                <Button type="submit" loading={changingPassword}>
                  Change Password
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Data Management Tab */}
      {activeTab === 'data' && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Export Data</CardTitle>
              <CardDescription>Download a complete backup of all your data as JSON</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-600">Export includes:</p>
                  <ul className="list-disc list-inside text-sm text-gray-500 mt-2 space-y-1">
                    <li>All students (regular and irregular)</li>
                    <li>All collection activities</li>
                    <li>All student dues and exemptions</li>
                    <li>All payment transactions</li>
                    <li>All payment reversals and audit trail</li>
                  </ul>
                </div>
                <Button onClick={handleExportAll} loading={exporting}>
                  <Download className="h-4 w-4 mr-2" />
                  Export All Data
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="border-amber-200">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-amber-600" />
                Import Data
              </CardTitle>
              <CardDescription>Restore data from a previous backup (use with caution)</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <p className="text-sm text-amber-800 bg-amber-50 p-3 rounded-lg">
                  <strong>Warning:</strong> Importing data may overwrite existing records. 
                  Always export a backup before importing. This action cannot be easily undone.
                </p>
                <Input
                  label="Select Backup File (JSON)"
                  type="file"
                  accept=".json"
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                />
                <Button 
                  onClick={handleImport} 
                  loading={importing}
                  variant="destructive"
                  disabled={!importFile}
                >
                  <Upload className="h-4 w-4 mr-2" />
                  Import Data
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Database Information</CardTitle>
              <CardDescription>Connection and backup details</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-gray-500">Database</p>
                  <p className="font-mono font-medium">Supabase (PostgreSQL)</p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-gray-500">Row Level Security</p>
                  <p className="font-mono font-medium text-green-600">Enabled</p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-gray-500">Backup Strategy</p>
                  <p className="font-mono font-medium">Automated daily (Supabase) + Manual export</p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-gray-500">Timezone</p>
                  <p className="font-mono font-medium">Asia/Manila</p>
                </div>
              </div>
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <h4 className="font-medium text-blue-900 mb-2">Supabase Automated Backups</h4>
                <p className="text-sm text-blue-800">
                  Supabase provides automated daily backups with point-in-time recovery. 
                  Access these in your Supabase Dashboard → Database → Backups.
                  For production use, enable Point-in-Time Recovery (PITR) for up to 7-day recovery.
                </p>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {/* About Tab */}
      {activeTab === 'about' && (
        <Card>
          <CardHeader>
            <CardTitle>About ClassPay</CardTitle>
            <CardDescription>Version and license information</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-lg">
              <div className="h-16 w-16 rounded-xl bg-primary-100 flex items-center justify-center">
                <CheckCircle className="h-8 w-8 text-primary-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold">ClassPay: Class Payment Tracker</h3>
                <p className="text-gray-500">Version 1.0.0</p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-4 bg-gray-50 rounded-lg">
                <p className="text-gray-500">Tech Stack</p>
                <p className="font-medium">React + TypeScript + Vite</p>
                <p className="font-medium">Tailwind CSS + shadcn/ui</p>
                <p className="font-medium">Supabase (PostgreSQL)</p>
              </div>
              <div className="p-4 bg-gray-50 rounded-lg">
                <p className="text-gray-500">Features</p>
                <p className="font-medium">Student Management</p>
                <p className="font-medium">Payment Tracking</p>
                <p className="font-medium">Reports & Export</p>
                <p className="font-medium">Audit Trail</p>
              </div>
            </div>
            <div className="pt-4 border-t">
              <p className="text-sm text-gray-500">
                Built for class mayors to easily track payments and contributions.
                Designed to work seamlessly on both mobile and desktop browsers.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Sign Out */}
      <div className="pt-4 border-t">
        <Button variant="destructive" onClick={handleSignOut} className="w-full">
          Sign Out
        </Button>
      </div>
    </div>
  );
}