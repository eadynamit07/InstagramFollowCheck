const fs = require('fs');

function extractUsernames(json) {
    const names = [];

    function walk(data, parentKey = '') {
        if (Array.isArray(data)) {
            for (const item of data) {
                if (typeof item === 'string') {
                    const pk = parentKey.toLowerCase();
                    if (pk.includes('following') || pk.includes('follower') || pk.includes('users') || pk.includes('accounts')) {
                        names.push(item.toLowerCase().trim());
                    }
                } else {
                    walk(item, parentKey);
                }
            }
        } else if (typeof data === 'object' && data !== null) {
            if (data.string_list_data && Array.isArray(data.string_list_data)) {
                for (const s of data.string_list_data) {
                    if (s && typeof s.value === 'string') {
                        if (s.href && typeof s.href === 'string' && s.href.includes('/explore/')) continue;
                        names.push(s.value.toLowerCase().trim());
                    } else if (s && typeof s.href === 'string' && s.href.includes('instagram.com/')) {
                        try {
                            const parts = s.href.split('instagram.com/');
                            if (parts[1]) {
                                const user = parts[1].split(/[/?#]/)[0];
                                if (user && user !== 'explore') names.push(user.toLowerCase().trim());
                            }
                        } catch (e) {}
                    }
                }
            }
            if (typeof data.value === 'string' && data.value && data.href && typeof data.href === 'string') {
                if (data.href.includes('instagram.com/') && !data.href.includes('/explore/')) {
                    names.push(data.value.toLowerCase().trim());
                }
            }
            if (typeof data.username === 'string' && data.username) {
                names.push(data.username.toLowerCase().trim());
            }

            for (const key of Object.keys(data)) {
                walk(data[key], key);
            }
        }
    }

    walk(json);
    return names;
}

const mock1 = {
  "relationships_following": [
    {
      "title": "",
      "media_list_data": [],
      "string_list_data": [
        {
          "href": "https://www.instagram.com/test1",
          "value": "test1",
          "timestamp": 123
        }
      ]
    }
  ]
};

console.log("Mock 1 (string_list_data):", extractUsernames(mock1));
