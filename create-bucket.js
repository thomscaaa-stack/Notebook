#!/usr/bin/env node

/**
 * Create Documents Storage Bucket
 */

const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function createBucket() {
  console.log('📦 Creating "documents" storage bucket...\n');

  try {
    const { data, error } = await supabase.storage.createBucket('documents', {
      public: false,
      fileSizeLimit: 10485760, // 10MB
      allowedMimeTypes: [
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
        'application/vnd.openxmlformats-officedocument.presentationml.presentation', // .pptx
        'application/msword', // .doc
        'application/vnd.ms-excel', // .xls
        'application/vnd.ms-powerpoint', // .ppt
        'text/plain'
      ]
    });

    if (error) {
      if (error.message.includes('already exists')) {
        console.log('✅ Bucket already exists - no action needed\n');
        return true;
      }
      console.error('❌ Failed to create bucket:', error.message);
      console.log('\nNote: You may need to create the bucket manually in Supabase Dashboard:');
      console.log('  1. Go to: https://app.supabase.com/project/kgwgpirsacaetykqfzrf/storage/buckets');
      console.log('  2. Click "Create a new bucket"');
      console.log('  3. Name: documents');
      console.log('  4. Public: No (unchecked)');
      console.log('  5. File size limit: 10 MB\n');
      return false;
    }

    console.log('✅ Successfully created documents bucket!\n');
    return true;
  } catch (err) {
    console.error('❌ Error:', err.message);
    return false;
  }
}

createBucket().then(success => {
  if (success) {
    console.log('🎉 Setup complete! Run: node verify-migration.js');
  }
  process.exit(success ? 0 : 1);
});
