#!/usr/bin/env node

const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function debug() {
  console.log('🔍 Debugging storage bucket access...\n');

  // Try listing buckets
  console.log('Attempting to list all buckets:');
  const { data: buckets, error: listError } = await supabase.storage.listBuckets();

  if (listError) {
    console.log('❌ Error listing buckets:', listError.message);
  } else {
    console.log('✅ Buckets found:', buckets.length);
    buckets.forEach(b => console.log(`   - ${b.name} (public: ${b.public})`));
  }

  console.log('\nAttempting to access documents bucket directly:');
  const { data: files, error: filesError } = await supabase.storage.from('documents').list();

  if (filesError) {
    console.log('❌ Error:', filesError.message);
  } else {
    console.log('✅ Successfully accessed documents bucket');
    console.log(`   Files: ${files.length}`);
  }
}

debug();
